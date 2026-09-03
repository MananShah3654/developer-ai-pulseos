import { authorize } from '@pulseos/auth';
import type { IntegrationRepositories, KnowledgeRepositories } from '@pulseos/database';
import {
  connectIntegration,
  createConnectorSyncState,
  createKnowledgeItem,
  disconnectIntegration,
  type IntegrationAccount,
  type IntegrationProvider,
  type KnowledgeItem,
  recordSyncFailure,
  recordSyncSuccess,
  refreshKnowledgeItem,
  type TenantContext,
} from '@pulseos/domain';
import { AppError, notFoundError, validationError } from '@pulseos/shared';

import type { Clock, IdGenerator } from '../ports';
import { recordWorkRelation, type WorkGraphServiceDeps } from './work-graph-service';
import type { WorkServiceDeps } from './work-service';
import { listWorkItems } from './work-service';

/**
 * Knowledge and communication connectors (§79, Milestone 18) — Confluence
 * (the first knowledge connector) and Slack (the first communication
 * connector), behind one generalized connect/sync/disconnect flow.
 */
export interface KnowledgeConnectorClient {
  listPages?(scopeKey: string, cursor?: string | null): Promise<{
    readonly pages: readonly {
      readonly id: string;
      readonly title: string;
      readonly url: string;
      readonly excerpt: string;
      readonly authorName: string | null;
      readonly updatedAt: Date;
    }[];
    readonly nextCursor: string | null;
  }>;
  listMessages?(scopeKey: string, cursor?: string | null): Promise<{
    readonly messages: readonly {
      readonly ts: string;
      readonly channelName: string;
      readonly authorName: string | null;
      readonly text: string;
      readonly permalink: string | null;
      readonly postedAt: Date;
    }[];
    readonly nextCursor: string | null;
  }>;
}

export interface KnowledgeServiceDeps {
  readonly work: WorkServiceDeps['work'];
  readonly integrations: IntegrationRepositories;
  readonly knowledge: KnowledgeRepositories;
  readonly workGraph: WorkGraphServiceDeps['workGraph'];
  readonly clock: Clock;
  readonly ids: IdGenerator;
}

const KNOWLEDGE_PROVIDERS: readonly IntegrationProvider[] = ['CONFLUENCE', 'SLACK'];

export interface ConnectKnowledgeConnectorInput {
  readonly provider: IntegrationProvider;
  readonly baseUrl: string;
  readonly mock?: boolean;
}

export async function connectKnowledgeConnector(
  deps: KnowledgeServiceDeps,
  ctx: TenantContext,
  input: ConnectKnowledgeConnectorInput,
): Promise<IntegrationAccount> {
  authorize(ctx, 'knowledge.manage');

  if (!KNOWLEDGE_PROVIDERS.includes(input.provider)) {
    throw validationError(`${input.provider} has no connector implemented yet`, {
      code: 'knowledge.provider_not_implemented',
      details: { provider: input.provider },
    });
  }

  const now = deps.clock.now();
  const account = connectIntegration({
    id: deps.ids.next('integ'),
    organizationId: ctx.organizationId,
    provider: input.provider,
    mock: input.mock ?? true,
    baseUrl: input.baseUrl,
    connectedByUserId: ctx.userId,
    now,
  });

  return deps.integrations.integrationAccounts.create(ctx, account);
}

export async function disconnectKnowledgeConnector(
  deps: KnowledgeServiceDeps,
  ctx: TenantContext,
  integrationAccountId: string,
): Promise<IntegrationAccount> {
  authorize(ctx, 'knowledge.manage');

  const account = await deps.integrations.integrationAccounts.findById(ctx, integrationAccountId);
  if (account === null) {
    throw notFoundError(`Integration account ${integrationAccountId} not found`, {
      code: 'knowledge.account_not_found',
    });
  }

  // Real, working cleanup: tokens are cleared (disconnectIntegration).
  // Ingested KnowledgeItems are kept — their WorkRelations are real
  // evidence of what was already correlated — but nothing syncs again
  // until reconnected.
  return deps.integrations.integrationAccounts.update(ctx, disconnectIntegration(account, deps.clock.now()));
}

const JIRA_KEY_PATTERN = /[A-Z][A-Z0-9]+-\d+/g;

function extractMentionedJiraKeys(text: string): readonly string[] {
  return [...new Set(text.match(JIRA_KEY_PATTERN) ?? [])];
}

export interface SyncKnowledgeScopeInput {
  readonly integrationAccountId: string;
  readonly projectId: string;
  readonly scopeKey: string;
}

export interface SyncKnowledgeScopeResult {
  readonly itemsSynced: number;
  readonly relationsCreated: number;
}

/** Bounded — a real "do not ingest an entire tenant" guard, not just the scope selection itself. */
const MAX_PAGES_PER_SYNC = 20;

/**
 * Normalizes external content into `KnowledgeItem`s, then correlates each
 * one deterministically: a Jira key mentioned in its title/excerpt that
 * matches an existing `WorkItem`'s linked issue creates a real
 * `MENTIONS` edge (§78). AI-assisted correlation is explicitly not
 * attempted here (§79's own "Explicitly not done").
 */
export async function syncKnowledgeScope(
  deps: KnowledgeServiceDeps,
  ctx: TenantContext,
  client: KnowledgeConnectorClient,
  input: SyncKnowledgeScopeInput,
): Promise<SyncKnowledgeScopeResult> {
  authorize(ctx, 'knowledge.manage');

  const account = await deps.integrations.integrationAccounts.findById(ctx, input.integrationAccountId);
  if (account === null) {
    throw notFoundError(`Integration account ${input.integrationAccountId} not found`, {
      code: 'knowledge.account_not_found',
    });
  }

  let now = deps.clock.now();
  let syncState = await deps.knowledge.syncStates.findByScope(ctx, account.id, input.scopeKey);
  if (syncState === null) {
    syncState = await deps.knowledge.syncStates.create(
      ctx,
      createConnectorSyncState({
        id: deps.ids.next('syncstate'),
        organizationId: ctx.organizationId,
        integrationAccountId: account.id,
        scopeKey: input.scopeKey,
        now,
      }),
    );
  }

  const itemType = account.provider === 'CONFLUENCE' ? 'CONFLUENCE_PAGE' : 'SLACK_MESSAGE';
  const workItems = await listWorkItems(deps, ctx, { projectId: input.projectId });
  const jiraKeyToWorkItemId = new Map<string, string>();
  for (const item of workItems) {
    for (const link of item.externalLinks) {
      if (link.type === 'JIRA_ISSUE') jiraKeyToWorkItemId.set(link.externalId, item.id);
    }
  }

  try {
    let itemsSynced = 0;
    let relationsCreated = 0;
    let cursor: string | null = syncState.cursor;
    let pagesFetched = 0;

    do {
      const normalized: { externalId: string; title: string; excerpt: string; sourceUpdatedAt: Date; authorExternalName: string | null; url: string | null }[] = [];

      if (account.provider === 'CONFLUENCE' && client.listPages !== undefined) {
        const result = await client.listPages(input.scopeKey, cursor);
        for (const page of result.pages) {
          normalized.push({
            externalId: page.id,
            title: page.title,
            excerpt: page.excerpt,
            sourceUpdatedAt: page.updatedAt,
            authorExternalName: page.authorName,
            url: page.url,
          });
        }
        cursor = result.nextCursor;
      } else if (account.provider === 'SLACK' && client.listMessages !== undefined) {
        const result = await client.listMessages(input.scopeKey, cursor);
        for (const message of result.messages) {
          normalized.push({
            externalId: message.ts,
            title: `#${message.channelName} @ ${message.ts}`,
            excerpt: message.text,
            sourceUpdatedAt: message.postedAt,
            authorExternalName: message.authorName,
            url: message.permalink,
          });
        }
        cursor = result.nextCursor;
      } else {
        break;
      }

      for (const raw of normalized) {
        const existing = await deps.knowledge.knowledgeItems.findByExternalId(ctx, itemType, raw.externalId);
        now = deps.clock.now();

        let item: KnowledgeItem;
        if (existing === null) {
          item = await deps.knowledge.knowledgeItems.create(
            ctx,
            createKnowledgeItem({
              id: deps.ids.next('knowitem'),
              organizationId: ctx.organizationId,
              projectId: input.projectId,
              integrationAccountId: account.id,
              type: itemType,
              externalId: raw.externalId,
              title: raw.title,
              url: raw.url,
              excerpt: raw.excerpt,
              authorExternalName: raw.authorExternalName,
              sourceUpdatedAt: raw.sourceUpdatedAt,
              now,
            }),
          );
        } else {
          item = await deps.knowledge.knowledgeItems.update(
            ctx,
            refreshKnowledgeItem(existing, { title: raw.title, excerpt: raw.excerpt, sourceUpdatedAt: raw.sourceUpdatedAt }, now),
          );
        }
        itemsSynced += 1;

        for (const jiraKey of extractMentionedJiraKeys(`${raw.title} ${raw.excerpt}`)) {
          const workItemId = jiraKeyToWorkItemId.get(jiraKey);
          if (workItemId === undefined) continue;

          const alreadyExisted = await deps.workGraph.workRelations.findValidByTriple(
            ctx,
            'KNOWLEDGE_ITEM',
            item.id,
            'MENTIONS',
            'WORK_ITEM',
            workItemId,
          );
          await recordWorkRelation(deps, ctx, {
            sourceType: 'KNOWLEDGE_ITEM',
            sourceId: item.id,
            relationType: 'MENTIONS',
            targetType: 'WORK_ITEM',
            targetId: workItemId,
            provenance: 'SYSTEM_DERIVED',
            projectId: input.projectId,
          });
          if (alreadyExisted === null) relationsCreated += 1;
        }
      }

      pagesFetched += 1;
    } while (cursor !== null && pagesFetched < MAX_PAGES_PER_SYNC);

    syncState = await deps.knowledge.syncStates.update(
      ctx,
      recordSyncSuccess(syncState, { cursor, itemsSynced }, deps.clock.now()),
    );

    return { itemsSynced, relationsCreated };
  } catch (error) {
    await deps.knowledge.syncStates.update(
      ctx,
      recordSyncFailure(syncState, AppError.from(error).message, deps.clock.now()),
    );
    throw error;
  }
}

export async function listKnowledgeItemsForProject(
  deps: KnowledgeServiceDeps,
  ctx: TenantContext,
  projectId: string,
): Promise<readonly KnowledgeItem[]> {
  authorize(ctx, 'knowledge.read');

  return deps.knowledge.knowledgeItems.listByProject(ctx, projectId);
}
