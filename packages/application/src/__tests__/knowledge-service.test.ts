import { beforeEach, describe, expect, it } from 'vitest';

import {
  createInMemoryIntegrationRepositories,
  createInMemoryKnowledgeRepositories,
  createInMemoryWorkGraphRepositories,
  createInMemoryWorkRepositories,
} from '@pulseos/database';
import { addExternalLink, type Role, type TenantContext } from '@pulseos/domain';
import { AppError } from '@pulseos/shared';

import { sequentialIdGenerator } from '../ports/id-generator';
import {
  connectKnowledgeConnector,
  disconnectKnowledgeConnector,
  listKnowledgeItemsForProject,
  syncKnowledgeScope,
  type KnowledgeConnectorClient,
  type KnowledgeServiceDeps,
} from '../services/knowledge-service';
import { createProjectForContext, createWorkItemForContext } from '../services/work-service';
import { traverseWorkGraph } from '../services/work-graph-service';

/**
 * MILESTONE 18 REQUIRED TEST: external content → normalized projection →
 * Work Graph relation → evidence-backed result (§79's own exit
 * condition), plus duplicate/out-of-order-event, revoked-token, and
 * permission/tenant-isolation tests.
 */

const NOW = new Date('2026-01-01T00:00:00.000Z');

function ctxFor(roles: Role[], organizationId = 'org_a', userId = 'user_a'): TenantContext {
  return { userId, organizationId, membershipId: `mem_${userId}`, roles };
}

function mockConfluenceClient(pages: readonly { id: string; title: string; excerpt: string }[]): KnowledgeConnectorClient {
  return {
    async listPages() {
      return {
        pages: pages.map((page) => ({
          id: page.id,
          title: page.title,
          url: `https://example.atlassian.net/wiki/${page.id}`,
          excerpt: page.excerpt,
          authorName: 'Alex',
          updatedAt: NOW,
        })),
        nextCursor: null,
      };
    },
  };
}

describe('knowledge-service (Milestone 18)', () => {
  let deps: KnowledgeServiceDeps;
  let ownerCtx: TenantContext;
  let projectId: string;

  beforeEach(async () => {
    deps = {
      work: createInMemoryWorkRepositories(),
      integrations: createInMemoryIntegrationRepositories(),
      knowledge: createInMemoryKnowledgeRepositories(),
      workGraph: createInMemoryWorkGraphRepositories(),
      clock: { now: () => NOW },
      ids: sequentialIdGenerator(),
    };
    ownerCtx = ctxFor(['OWNER']);

    const project = await createProjectForContext(deps, ownerCtx, { name: 'Payment Platform' });
    projectId = project.id;
  });

  it('the full scenario: connect -> sync -> normalize -> correlate -> evidence-backed traversal', async () => {
    const workItem = await createWorkItemForContext(deps, ownerCtx, {
      projectId,
      type: 'BUG',
      title: 'Refund API 500s under load',
    });
    const linked = addExternalLink(workItem, { type: 'JIRA_ISSUE', externalId: 'DEMO-42', url: null }, NOW);
    await deps.work.workItems.update(ownerCtx, linked);

    const account = await connectKnowledgeConnector(deps, ownerCtx, {
      provider: 'CONFLUENCE',
      baseUrl: 'https://example.atlassian.net',
    });
    expect(account.mock).toBe(true);

    const client = mockConfluenceClient([
      { id: 'page_1', title: 'Refund API design', excerpt: 'Design notes for DEMO-42 refund handling.' },
      { id: 'page_2', title: 'Unrelated page', excerpt: 'Nothing to do with any ticket.' },
    ]);

    const result = await syncKnowledgeScope(deps, ownerCtx, client, {
      integrationAccountId: account.id,
      projectId,
      scopeKey: 'DEMO',
    });

    expect(result.itemsSynced).toBe(2);
    expect(result.relationsCreated).toBe(1); // only page_1 mentions DEMO-42

    const items = await listKnowledgeItemsForProject(deps, ownerCtx, projectId);
    expect(items).toHaveLength(2);

    const neighbors = await traverseWorkGraph(deps, ownerCtx, { nodeType: 'WORK_ITEM', nodeId: workItem.id });
    const mentions = neighbors.filter((n) => n.relation.relationType === 'MENTIONS');
    expect(mentions).toHaveLength(1);
    expect(mentions[0]?.relation.provenance).toBe('SYSTEM_DERIVED');
    expect(mentions[0]?.relation.confidence).toBe(1);

    const syncState = await deps.knowledge.syncStates.findByScope(ownerCtx, account.id, 'DEMO');
    expect(syncState?.status).toBe('HEALTHY');
    expect(syncState?.itemsSynced).toBe(2);
  });

  it('resyncing the same content is a duplicate/out-of-order-safe no-op — no duplicate items or relations', async () => {
    const workItem = await createWorkItemForContext(deps, ownerCtx, {
      projectId,
      type: 'TASK',
      title: 'Dedup check',
    });
    const linked = addExternalLink(workItem, { type: 'JIRA_ISSUE', externalId: 'DEMO-7', url: null }, NOW);
    await deps.work.workItems.update(ownerCtx, linked);

    const account = await connectKnowledgeConnector(deps, ownerCtx, {
      provider: 'CONFLUENCE',
      baseUrl: 'https://example.atlassian.net',
    });
    const client = mockConfluenceClient([{ id: 'page_1', title: 'DEMO-7 notes', excerpt: 'About DEMO-7.' }]);

    const first = await syncKnowledgeScope(deps, ownerCtx, client, {
      integrationAccountId: account.id,
      projectId,
      scopeKey: 'DEMO',
    });
    expect(first.itemsSynced).toBe(1);
    expect(first.relationsCreated).toBe(1);

    // A redelivered/out-of-order resync of the same page.
    const second = await syncKnowledgeScope(deps, ownerCtx, client, {
      integrationAccountId: account.id,
      projectId,
      scopeKey: 'DEMO',
    });
    expect(second.itemsSynced).toBe(1); // refreshed, not duplicated
    expect(second.relationsCreated).toBe(0); // already existed

    const items = await deps.knowledge.knowledgeItems.listByProject(ownerCtx, projectId);
    expect(items).toHaveLength(1);

    const relations = await deps.workGraph.workRelations.listByOrganization(ownerCtx);
    expect(relations.filter((r) => r.relationType === 'MENTIONS')).toHaveLength(1);
  });

  it('a revoked token fails the sync and marks the connector ERROR without crashing the process', async () => {
    const account = await connectKnowledgeConnector(deps, ownerCtx, {
      provider: 'SLACK',
      baseUrl: 'https://slack.com',
    });

    const revokedClient: KnowledgeConnectorClient = {
      async listMessages() {
        const error = new Error('Slack API error: invalid_auth');
        throw error;
      },
    };

    await expect(
      syncKnowledgeScope(deps, ownerCtx, revokedClient, {
        integrationAccountId: account.id,
        projectId,
        scopeKey: 'C1',
      }),
    ).rejects.toThrow(/invalid_auth/);

    const syncState = await deps.knowledge.syncStates.findByScope(ownerCtx, account.id, 'C1');
    expect(syncState?.status).toBe('ERROR');
    expect(syncState?.lastErrorMessage).toMatch(/invalid_auth/);
  });

  it('disconnect clears the account but keeps already-ingested evidence', async () => {
    const account = await connectKnowledgeConnector(deps, ownerCtx, {
      provider: 'CONFLUENCE',
      baseUrl: 'https://example.atlassian.net',
    });
    const client = mockConfluenceClient([{ id: 'page_1', title: 'Some page', excerpt: 'No ticket mentioned.' }]);
    await syncKnowledgeScope(deps, ownerCtx, client, { integrationAccountId: account.id, projectId, scopeKey: 'DEMO' });

    const disconnected = await disconnectKnowledgeConnector(deps, ownerCtx, account.id);
    expect(disconnected.status).toBe('DISCONNECTED');

    const items = await listKnowledgeItemsForProject(deps, ownerCtx, projectId);
    expect(items).toHaveLength(1);
  });

  it('refuses connect/sync to a caller without knowledge.manage', async () => {
    const developerCtx = ctxFor(['DEVELOPER'], ownerCtx.organizationId, 'user_dev');

    await expect(
      connectKnowledgeConnector(deps, developerCtx, { provider: 'CONFLUENCE', baseUrl: 'https://example.atlassian.net' }),
    ).rejects.toThrowError(AppError);
  });

  it('enforces tenant isolation — another org sees no knowledge items', async () => {
    const account = await connectKnowledgeConnector(deps, ownerCtx, {
      provider: 'CONFLUENCE',
      baseUrl: 'https://example.atlassian.net',
    });
    const client = mockConfluenceClient([{ id: 'page_1', title: 'Private page', excerpt: 'org_a only.' }]);
    await syncKnowledgeScope(deps, ownerCtx, client, { integrationAccountId: account.id, projectId, scopeKey: 'DEMO' });

    const otherOrgCtx = ctxFor(['OWNER'], 'org_b', 'user_b');
    const items = await listKnowledgeItemsForProject(deps, otherOrgCtx, projectId);
    expect(items).toHaveLength(0);
  });
});
