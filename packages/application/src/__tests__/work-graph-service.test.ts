import { beforeEach, describe, expect, it } from 'vitest';

import {
  createInMemoryGitHubRepositories,
  createInMemoryMeetingRepositories,
  createInMemoryWorkGraphRepositories,
  createInMemoryWorkRepositories,
  InMemoryCodingRunRepository,
} from '@pulseos/database';
import {
  addExternalLink,
  connectGitHubRepository,
  createCodingRun,
  createCommitment,
  createRequirement,
  linkCommitmentToWorkItem,
  type Role,
  type TenantContext,
  transitionWorkItem,
} from '@pulseos/domain';
import { AppError } from '@pulseos/shared';

import { sequentialIdGenerator } from '../ports/id-generator';
import { createProjectForContext, createWorkItemForContext } from '../services/work-service';
import {
  backfillWorkRelationsForOrganization,
  invalidateWorkRelationForContext,
  recordOutcomeForContext,
  recordTestRunForContext,
  recordWorkRelation,
  traverseWorkGraph,
  type WorkGraphServiceDeps,
} from '../services/work-graph-service';

/**
 * MILESTONE 17 REQUIRED TEST: from one seeded task, traverse meeting
 * decision → requirement → WorkItem/Jira issue → assignee → GitHub PR →
 * QA test/bug → outcome — every edge carrying its own source and
 * confidence, plus the required dedup/invalidation/authorization tests.
 */

const NOW = new Date('2026-01-01T00:00:00.000Z');

function ctxFor(roles: Role[], organizationId = 'org_a', userId = 'user_a'): TenantContext {
  return { userId, organizationId, membershipId: `mem_${userId}`, roles };
}

describe('work-graph-service (Milestone 17)', () => {
  let deps: WorkGraphServiceDeps;
  let ownerCtx: TenantContext;
  let projectId: string;

  beforeEach(async () => {
    deps = {
      work: createInMemoryWorkRepositories(),
      meetings: createInMemoryMeetingRepositories(),
      codingRuns: new InMemoryCodingRunRepository(),
      workGraph: createInMemoryWorkGraphRepositories(),
      clock: { now: () => NOW },
      ids: sequentialIdGenerator(),
    };
    ownerCtx = ctxFor(['OWNER']);

    const project = await createProjectForContext(deps, ownerCtx, { name: 'Payment Platform' });
    projectId = project.id;
  });

  it('the full scenario: decision -> requirement -> work item -> assignee -> PR -> QA -> outcome, backfilled and traversable', async () => {
    const workItem = await createWorkItemForContext(deps, ownerCtx, {
      projectId,
      type: 'BUG',
      title: 'Refund API 500s under load',
    });

    const requirement = await deps.work.requirements.create(
      ownerCtx,
      createRequirement({
        id: 'req_1',
        organizationId: ownerCtx.organizationId,
        projectId,
        title: 'Refunds must complete within 5s under peak load',
        now: NOW,
      }),
    );

    const commitment = await deps.meetings.commitments.create(
      ownerCtx,
      createCommitment({
        id: 'commit_1',
        organizationId: ownerCtx.organizationId,
        projectId,
        text: 'Manish will fix the refund API today.',
        source: { meetingId: 'meeting_1', timestampStartSeconds: 12, timestampEndSeconds: 20 },
        now: NOW,
      }),
    );
    await deps.meetings.commitments.update(
      ownerCtx,
      linkCommitmentToWorkItem(commitment, workItem.id, NOW),
    );

    let linkedWorkItem = addExternalLink(
      workItem,
      { type: 'JIRA_ISSUE', externalId: 'DEMO-42', url: null },
      NOW,
    );
    linkedWorkItem = addExternalLink(
      linkedWorkItem,
      { type: 'GITHUB_PULL_REQUEST', externalId: '17', url: 'https://github.com/acme/repo/pull/17' },
      NOW,
    );
    linkedWorkItem = { ...linkedWorkItem, assigneeId: 'user_dev' };
    await deps.work.workItems.update(ownerCtx, linkedWorkItem);

    const repository = await createInMemoryGitHubRepositories().repositories.create(
      ownerCtx,
      connectGitHubRepository({
        id: 'repo_1',
        organizationId: ownerCtx.organizationId,
        integrationAccountId: 'integ_1',
        owner: 'acme',
        name: 'repo',
        defaultBranch: 'main',
        url: 'https://github.com/acme/repo',
        now: NOW,
      }),
    );
    const codingRun = await deps.codingRuns.create(
      ownerCtx,
      createCodingRun({
        id: 'coderun_1',
        organizationId: ownerCtx.organizationId,
        workItemId: workItem.id,
        agentDefinitionId: 'agent_1',
        repositoryId: repository.id,
        branchName: 'pulseos/agent/coderun_1',
        baseBranch: 'main',
        createdByUserId: ownerCtx.userId,
        now: NOW,
      }),
    );

    // Real transitions to TESTING, then a real QA verdict.
    let progressing = await deps.work.workItems.findById(ownerCtx, workItem.id);
    progressing = await deps.work.workItems.update(ownerCtx, transitionWorkItem(progressing!, 'TODO', NOW));
    progressing = await deps.work.workItems.update(ownerCtx, transitionWorkItem(progressing!, 'IN_PROGRESS', NOW));
    progressing = await deps.work.workItems.update(ownerCtx, transitionWorkItem(progressing!, 'READY_FOR_QA', NOW));
    await deps.work.workItems.update(ownerCtx, transitionWorkItem(progressing!, 'TESTING', NOW));

    const { workItem: tested, testRun } = await recordTestRunForContext(deps, ownerCtx, {
      workItemId: workItem.id,
      result: 'PASSED',
    });
    expect(tested.status).toBe('DONE');
    expect(testRun.result).toBe('PASSED');

    const outcome = await recordOutcomeForContext(deps, ownerCtx, {
      workItemId: workItem.id,
      description: 'Refund latency dropped under peak load.',
      result: 'POSITIVE',
    });

    const backfill = await backfillWorkRelationsForOrganization(deps, ownerCtx);
    expect(backfill.created).toBeGreaterThan(0);

    const neighbors = await traverseWorkGraph(deps, ownerCtx, {
      nodeType: 'WORK_ITEM',
      nodeId: workItem.id,
      maxDepth: 1,
    });

    const targets = neighbors.map((n) => `${n.relation.relationType}:${n.relation.targetType}:${n.relation.targetId}`);
    const sources = neighbors.map((n) => `${n.relation.relationType}:${n.relation.sourceType}:${n.relation.sourceId}`);

    expect(sources).toContain(`DECIDED:COMMITMENT:${commitment.id}`);
    expect(sources).toContain(`REQUIRES:REQUIREMENT:${requirement.id}`);
    expect(targets).toContain('ASSIGNED_TO:USER:user_dev');
    expect(targets).toContain('IMPLEMENTED_BY:JIRA_ISSUE:DEMO-42');
    expect(targets).toContain('IMPLEMENTED_BY:PULL_REQUEST:17');
    expect(targets).toContain(`IMPLEMENTED_BY:CODING_RUN:${codingRun.id}`);
    expect(targets).toContain(`VERIFIED_BY:TEST_RUN:${testRun.id}`);
    expect(targets).toContain(`DELIVERED_BY:OUTCOME:${outcome.id}`);

    // Every edge carries its own provenance/confidence.
    for (const neighbor of neighbors) {
      expect(neighbor.relation.provenance).toBeDefined();
      expect(neighbor.relation.confidence).toBeGreaterThanOrEqual(0);
      expect(neighbor.relation.confidence).toBeLessThanOrEqual(1);
    }

    // The REQUIRES edge is an honest heuristic, not a structural fact.
    const requiresEdge = neighbors.find((n) => n.relation.relationType === 'REQUIRES');
    expect(requiresEdge?.relation.confidence).toBeLessThan(1);
  });

  it('backfill is idempotent — re-running it creates nothing new', async () => {
    const workItem = await createWorkItemForContext(deps, ownerCtx, {
      projectId,
      type: 'TASK',
      title: 'Idempotency check',
    });
    const linked = { ...workItem, assigneeId: 'user_dev' };
    await deps.work.workItems.update(ownerCtx, linked);

    const first = await backfillWorkRelationsForOrganization(deps, ownerCtx);
    expect(first.created).toBeGreaterThan(0);

    const second = await backfillWorkRelationsForOrganization(deps, ownerCtx);
    expect(second.created).toBe(0);
  });

  it('recordWorkRelation dedupes an exact repeat rather than creating a second edge', async () => {
    const input = {
      sourceType: 'WORK_ITEM' as const,
      sourceId: 'work_x',
      relationType: 'ASSIGNED_TO' as const,
      targetType: 'USER' as const,
      targetId: 'user_x',
      provenance: 'HUMAN_CONFIRMED' as const,
    };

    const first = await recordWorkRelation(deps, ownerCtx, input);
    const second = await recordWorkRelation(deps, ownerCtx, input);

    expect(second.id).toBe(first.id);
    expect(await deps.workGraph.workRelations.listByOrganization(ownerCtx)).toHaveLength(1);
  });

  it('invalidating a relation removes it from a fresh traversal but keeps it queryable directly', async () => {
    const relation = await recordWorkRelation(deps, ownerCtx, {
      sourceType: 'WORK_ITEM',
      sourceId: 'work_y',
      relationType: 'ASSIGNED_TO',
      targetType: 'USER',
      targetId: 'user_y',
      provenance: 'HUMAN_CONFIRMED',
    });

    await invalidateWorkRelationForContext(deps, ownerCtx, relation.id);

    const neighbors = await traverseWorkGraph(deps, ownerCtx, { nodeType: 'WORK_ITEM', nodeId: 'work_y' });
    expect(neighbors).toHaveLength(0);

    const stillThere = await deps.workGraph.workRelations.findById(ownerCtx, relation.id);
    expect(stillThere).not.toBeNull();
    expect(stillThere?.validTo).not.toBeNull();
  });

  it('refuses backfill/invalidate to a caller without project.manage', async () => {
    const developerCtx = ctxFor(['DEVELOPER'], ownerCtx.organizationId, 'user_dev');

    await expect(backfillWorkRelationsForOrganization(deps, developerCtx)).rejects.toThrowError(AppError);

    const relation = await recordWorkRelation(deps, ownerCtx, {
      sourceType: 'WORK_ITEM',
      sourceId: 'work_z',
      relationType: 'ASSIGNED_TO',
      targetType: 'USER',
      targetId: 'user_z',
      provenance: 'HUMAN_CONFIRMED',
    });
    await expect(invalidateWorkRelationForContext(deps, developerCtx, relation.id)).rejects.toThrowError(AppError);
  });

  it('enforces tenant isolation on traversal — another org sees nothing', async () => {
    await recordWorkRelation(deps, ownerCtx, {
      sourceType: 'WORK_ITEM',
      sourceId: 'work_shared_id',
      relationType: 'ASSIGNED_TO',
      targetType: 'USER',
      targetId: 'user_a',
      provenance: 'HUMAN_CONFIRMED',
    });

    const otherOrgCtx = ctxFor(['OWNER'], 'org_b', 'user_b');
    const neighbors = await traverseWorkGraph(deps, otherOrgCtx, {
      nodeType: 'WORK_ITEM',
      nodeId: 'work_shared_id',
    });

    expect(neighbors).toHaveLength(0);
  });

  it('recordTestRunForContext refuses a work item that is not in TESTING', async () => {
    const workItem = await createWorkItemForContext(deps, ownerCtx, {
      projectId,
      type: 'TASK',
      title: 'Not ready for QA yet',
    });

    await expect(
      recordTestRunForContext(deps, ownerCtx, { workItemId: workItem.id, result: 'PASSED' }),
    ).rejects.toThrowError(AppError);
  });
});
