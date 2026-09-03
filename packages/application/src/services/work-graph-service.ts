import { authorize } from '@pulseos/auth';
import type { CodingRunRepository, MeetingRepositories, WorkGraphRepositories } from '@pulseos/database';
import {
  createOutcome,
  createTestRun,
  createWorkRelation,
  invalidateWorkRelation,
  markWorkItemTestFailed,
  type Outcome,
  type OutcomeResult,
  transitionWorkItem,
  type TenantContext,
  type TestRun,
  type TestRunResult,
  type WorkRelation,
  type WorkRelationNodeType,
  type WorkRelationType,
} from '@pulseos/domain';
import { notFoundError, validationError } from '@pulseos/shared';

import type { Clock, IdGenerator } from '../ports';
import type { WorkServiceDeps } from './work-service';
import { getWorkItem } from './work-service';

/**
 * The unified work graph (§78, Milestone 17) — recording, invalidating,
 * backfilling, and traversing `WorkRelation` edges, plus the two new node
 * types (`TestRun`, `Outcome`) nothing existing already covers.
 */
export interface WorkGraphServiceDeps {
  readonly work: WorkServiceDeps['work'];
  readonly meetings: MeetingRepositories;
  readonly codingRuns: CodingRunRepository;
  readonly workGraph: WorkGraphRepositories;
  readonly clock: Clock;
  readonly ids: IdGenerator;
}

export interface RecordWorkRelationInput {
  readonly sourceType: WorkRelationNodeType;
  readonly sourceId: string;
  readonly relationType: WorkRelationType;
  readonly targetType: WorkRelationNodeType;
  readonly targetId: string;
  readonly provenance: 'HUMAN_CONFIRMED' | 'SYSTEM_DERIVED' | 'AI_INFERRED';
  readonly confidence?: number;
  readonly projectId?: string | null;
  readonly createdByUserId?: string | null;
  readonly createdByAgentRunId?: string | null;
}

/**
 * Not permission-gated itself — a side effect of an already-authorized
 * write (backfill, an incremental hook), the same reasoning
 * `enqueueAgentJobForContext` (§76) documents for its own un-gated
 * enqueue. Deduplicates: a repeated call for the same edge returns the
 * existing valid one rather than creating a second.
 */
export async function recordWorkRelation(
  deps: Pick<WorkGraphServiceDeps, 'workGraph' | 'clock' | 'ids'>,
  ctx: TenantContext,
  input: RecordWorkRelationInput,
): Promise<WorkRelation> {
  const existing = await deps.workGraph.workRelations.findValidByTriple(
    ctx,
    input.sourceType,
    input.sourceId,
    input.relationType,
    input.targetType,
    input.targetId,
  );
  if (existing !== null) return existing;

  const relation = createWorkRelation({
    id: deps.ids.next('rel'),
    organizationId: ctx.organizationId,
    projectId: input.projectId ?? null,
    sourceType: input.sourceType,
    sourceId: input.sourceId,
    relationType: input.relationType,
    targetType: input.targetType,
    targetId: input.targetId,
    provenance: input.provenance,
    confidence: input.confidence,
    createdByUserId: input.createdByUserId ?? null,
    createdByAgentRunId: input.createdByAgentRunId ?? null,
    now: deps.clock.now(),
  });

  return deps.workGraph.workRelations.create(ctx, relation);
}

export async function invalidateWorkRelationForContext(
  deps: WorkGraphServiceDeps,
  ctx: TenantContext,
  id: string,
): Promise<WorkRelation> {
  authorize(ctx, 'project.manage');

  const relation = await deps.workGraph.workRelations.findById(ctx, id);
  if (relation === null) {
    throw notFoundError(`Work relation ${id} not found`, { code: 'work_relation.not_found' });
  }

  return deps.workGraph.workRelations.update(ctx, invalidateWorkRelation(relation, deps.clock.now()));
}

/**
 * Derives every backfillable edge (§78's fixed vocabulary, minus
 * `BLOCKS`/`DEPLOYED_AS`/`CAUSED`, which have no real source today) from
 * already-persisted state. Idempotent — `recordWorkRelation`'s dedup
 * makes a re-run a no-op for anything unchanged.
 */
export async function backfillWorkRelationsForOrganization(
  deps: WorkGraphServiceDeps,
  ctx: TenantContext,
): Promise<{ readonly created: number }> {
  authorize(ctx, 'project.manage');

  let created = 0;
  const countIfNew = async (input: RecordWorkRelationInput): Promise<void> => {
    const before = await deps.workGraph.workRelations.findValidByTriple(
      ctx,
      input.sourceType,
      input.sourceId,
      input.relationType,
      input.targetType,
      input.targetId,
    );
    await recordWorkRelation(deps, ctx, input);
    if (before === null) created += 1;
  };

  const workItems = await deps.work.workItems.list(ctx);
  const requirementsByProject = new Map<string, Awaited<ReturnType<typeof deps.work.requirements.listByProject>>>();

  for (const workItem of workItems) {
    if (workItem.assigneeId !== null) {
      await countIfNew({
        sourceType: 'WORK_ITEM',
        sourceId: workItem.id,
        relationType: 'ASSIGNED_TO',
        targetType: 'USER',
        targetId: workItem.assigneeId,
        provenance: 'SYSTEM_DERIVED',
        projectId: workItem.projectId,
      });
    }

    for (const link of workItem.externalLinks) {
      if (link.type === 'JIRA_ISSUE') {
        await countIfNew({
          sourceType: 'WORK_ITEM',
          sourceId: workItem.id,
          relationType: 'IMPLEMENTED_BY',
          targetType: 'JIRA_ISSUE',
          targetId: link.externalId,
          provenance: 'SYSTEM_DERIVED',
          projectId: workItem.projectId,
        });
      } else if (link.type === 'GITHUB_PULL_REQUEST') {
        await countIfNew({
          sourceType: 'WORK_ITEM',
          sourceId: workItem.id,
          relationType: 'IMPLEMENTED_BY',
          targetType: 'PULL_REQUEST',
          targetId: link.externalId,
          provenance: 'SYSTEM_DERIVED',
          projectId: workItem.projectId,
        });
      } else if (link.type === 'MEETING') {
        await countIfNew({
          sourceType: 'MEETING',
          sourceId: link.externalId,
          relationType: 'CREATED',
          targetType: 'WORK_ITEM',
          targetId: workItem.id,
          provenance: 'SYSTEM_DERIVED',
          projectId: workItem.projectId,
        });
      } else if (link.type === 'DOCUMENT') {
        await countIfNew({
          sourceType: 'DOCUMENT',
          sourceId: link.externalId,
          relationType: 'CREATED',
          targetType: 'WORK_ITEM',
          targetId: workItem.id,
          provenance: 'SYSTEM_DERIVED',
          projectId: workItem.projectId,
        });
      }
    }

    // The QA workspace's own "most recently updated project requirement"
    // heuristic (no real WorkItem -> Requirement foreign key exists) —
    // reused here rather than invented twice, but honestly marked with
    // reduced confidence since it's a project-level heuristic, not a
    // per-item link.
    if (!requirementsByProject.has(workItem.projectId)) {
      requirementsByProject.set(workItem.projectId, await deps.work.requirements.listByProject(ctx, workItem.projectId));
    }
    const requirements = requirementsByProject.get(workItem.projectId) ?? [];
    const mostRecent = [...requirements].sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())[0];
    if (mostRecent !== undefined) {
      await countIfNew({
        sourceType: 'REQUIREMENT',
        sourceId: mostRecent.id,
        relationType: 'REQUIRES',
        targetType: 'WORK_ITEM',
        targetId: workItem.id,
        provenance: 'SYSTEM_DERIVED',
        confidence: 0.5,
        projectId: workItem.projectId,
      });
    }

    const codingRuns = await deps.codingRuns.listByWorkItem(ctx, workItem.id);
    for (const run of codingRuns) {
      await countIfNew({
        sourceType: 'WORK_ITEM',
        sourceId: workItem.id,
        relationType: 'IMPLEMENTED_BY',
        targetType: 'CODING_RUN',
        targetId: run.id,
        provenance: 'SYSTEM_DERIVED',
        projectId: workItem.projectId,
      });
      await countIfNew({
        sourceType: 'WORK_ITEM',
        sourceId: workItem.id,
        relationType: 'ASSIGNED_TO',
        targetType: 'AGENT_DEFINITION',
        targetId: run.agentDefinitionId,
        provenance: 'SYSTEM_DERIVED',
        projectId: workItem.projectId,
      });
    }

    const testRuns = await deps.workGraph.testRuns.listByWorkItem(ctx, workItem.id);
    for (const run of testRuns) {
      await countIfNew({
        sourceType: 'WORK_ITEM',
        sourceId: workItem.id,
        relationType: 'VERIFIED_BY',
        targetType: 'TEST_RUN',
        targetId: run.id,
        provenance: 'SYSTEM_DERIVED',
        projectId: workItem.projectId,
      });
    }

    const outcomes = await deps.workGraph.outcomes.listByWorkItem(ctx, workItem.id);
    for (const outcome of outcomes) {
      await countIfNew({
        sourceType: 'WORK_ITEM',
        sourceId: workItem.id,
        relationType: 'DELIVERED_BY',
        targetType: 'OUTCOME',
        targetId: outcome.id,
        provenance: 'SYSTEM_DERIVED',
        projectId: workItem.projectId,
      });
    }
  }

  const commitments = await deps.meetings.commitments.listByOrganization(ctx);
  for (const commitment of commitments) {
    for (const workItemId of commitment.linkedWorkItemIds) {
      await countIfNew({
        sourceType: 'COMMITMENT',
        sourceId: commitment.id,
        relationType: 'DECIDED',
        targetType: 'WORK_ITEM',
        targetId: workItemId,
        provenance: 'SYSTEM_DERIVED',
        projectId: commitment.projectId,
      });
    }
  }

  return { created };
}

export interface GraphNeighbor {
  readonly relation: WorkRelation;
  readonly direction: 'OUT' | 'IN';
}

export interface TraverseWorkGraphInput {
  readonly nodeType: WorkRelationNodeType;
  readonly nodeId: string;
  readonly direction?: 'OUT' | 'IN' | 'BOTH';
  readonly maxDepth?: number;
  /** Include edges that have since been invalidated — off by default, since "current state" is the normal question. */
  readonly includeInvalid?: boolean;
}

/**
 * Walks outgoing/incoming edges from a starting node — the same shape
 * answers "why" (walk backward), "what changed" (caller filters by
 * `updatedAt`), "who owns this" (`ASSIGNED_TO`), "what is blocked"
 * (`BLOCKS`), and "what evidence proves completion"
 * (`VERIFIED_BY`/`DELIVERED_BY`), §78. Authorization is structural: every
 * repository call here is scoped by `ctx`, so a relation belonging to
 * another organization is never fetched at all.
 */
export async function traverseWorkGraph(
  deps: Pick<WorkGraphServiceDeps, 'workGraph' | 'clock'>,
  ctx: TenantContext,
  input: TraverseWorkGraphInput,
): Promise<readonly GraphNeighbor[]> {
  authorize(ctx, 'work.read');

  const direction = input.direction ?? 'BOTH';
  const maxDepth = Math.max(1, Math.min(input.maxDepth ?? 2, 5));
  const now = deps.clock.now();

  const visitedNodes = new Set<string>([`${input.nodeType}:${input.nodeId}`]);
  const visitedRelations = new Map<string, GraphNeighbor>();
  let frontier: readonly { readonly type: WorkRelationNodeType; readonly id: string }[] = [
    { type: input.nodeType, id: input.nodeId },
  ];

  for (let depth = 0; depth < maxDepth && frontier.length > 0; depth += 1) {
    const next: { type: WorkRelationNodeType; id: string }[] = [];

    for (const node of frontier) {
      const outgoing = direction === 'IN' ? [] : await deps.workGraph.workRelations.listBySource(ctx, node.type, node.id);
      const incoming = direction === 'OUT' ? [] : await deps.workGraph.workRelations.listByTarget(ctx, node.type, node.id);

      for (const relation of outgoing) {
        if (!input.includeInvalid && relation.validTo !== null && relation.validTo.getTime() <= now.getTime()) continue;
        visitedRelations.set(relation.id, { relation, direction: 'OUT' });

        const key = `${relation.targetType}:${relation.targetId}`;
        if (!visitedNodes.has(key)) {
          visitedNodes.add(key);
          next.push({ type: relation.targetType, id: relation.targetId });
        }
      }

      for (const relation of incoming) {
        if (!input.includeInvalid && relation.validTo !== null && relation.validTo.getTime() <= now.getTime()) continue;
        visitedRelations.set(relation.id, { relation, direction: 'IN' });

        const key = `${relation.sourceType}:${relation.sourceId}`;
        if (!visitedNodes.has(key)) {
          visitedNodes.add(key);
          next.push({ type: relation.sourceType, id: relation.sourceId });
        }
      }
    }

    frontier = next;
  }

  return [...visitedRelations.values()];
}

export interface RecordTestRunInput {
  readonly workItemId: string;
  readonly result: TestRunResult;
  readonly notes?: string | null;
}

/**
 * The one place this milestone creates a `TestRun` — a `WorkItem` really
 * leaving `TESTING`, not just any status change (§78: `changeWorkItemStatus`
 * itself stays untouched, since 13 other files depend on `WorkServiceDeps`
 * unchanged).
 */
export async function recordTestRunForContext(
  deps: WorkGraphServiceDeps,
  ctx: TenantContext,
  input: RecordTestRunInput,
): Promise<{ readonly workItem: Awaited<ReturnType<typeof getWorkItem>>; readonly testRun: TestRun }> {
  authorize(ctx, 'work.change_status');

  const workItem = await getWorkItem(deps, ctx, input.workItemId);
  if (workItem.status !== 'TESTING') {
    throw validationError(`Work item ${input.workItemId} is not in TESTING`, {
      code: 'test_run.not_testing',
      details: { status: workItem.status },
    });
  }

  const now = deps.clock.now();
  const testRun = createTestRun({
    id: deps.ids.next('testrun'),
    organizationId: ctx.organizationId,
    workItemId: workItem.id,
    result: input.result,
    notes: input.notes,
    testedByUserId: ctx.userId,
    now,
  });
  await deps.workGraph.testRuns.create(ctx, testRun);

  const updatedWorkItem =
    input.result === 'FAILED'
      ? markWorkItemTestFailed(workItem, now)
      : transitionWorkItem(workItem, 'DONE', now);
  const savedWorkItem = await deps.work.workItems.update(ctx, updatedWorkItem);

  await recordWorkRelation(deps, ctx, {
    sourceType: 'WORK_ITEM',
    sourceId: workItem.id,
    relationType: 'VERIFIED_BY',
    targetType: 'TEST_RUN',
    targetId: testRun.id,
    provenance: 'SYSTEM_DERIVED',
    createdByUserId: ctx.userId,
    projectId: workItem.projectId,
  });

  return { workItem: savedWorkItem, testRun };
}

export interface RecordOutcomeInput {
  readonly workItemId: string;
  readonly releaseId?: string | null;
  readonly description: string;
  readonly result: OutcomeResult;
}

export async function recordOutcomeForContext(
  deps: WorkGraphServiceDeps,
  ctx: TenantContext,
  input: RecordOutcomeInput,
): Promise<Outcome> {
  authorize(ctx, 'work.change_status');

  const workItem = await getWorkItem(deps, ctx, input.workItemId);

  const outcome = createOutcome({
    id: deps.ids.next('outcome'),
    organizationId: ctx.organizationId,
    workItemId: workItem.id,
    releaseId: input.releaseId,
    description: input.description,
    result: input.result,
    recordedByUserId: ctx.userId,
    now: deps.clock.now(),
  });
  await deps.workGraph.outcomes.create(ctx, outcome);

  await recordWorkRelation(deps, ctx, {
    sourceType: 'WORK_ITEM',
    sourceId: workItem.id,
    relationType: 'DELIVERED_BY',
    targetType: 'OUTCOME',
    targetId: outcome.id,
    provenance: 'SYSTEM_DERIVED',
    createdByUserId: ctx.userId,
    projectId: workItem.projectId,
  });

  return outcome;
}

