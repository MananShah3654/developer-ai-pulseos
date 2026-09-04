import { authorize } from '@pulseos/auth';
import type { AgentJobRepository, AiRepositories, CodingRunRepository, GoalRepositories } from '@pulseos/database';
import type {
  AgentRun,
  Approval,
  ApprovalStatus,
  AuditLogEntry,
  CodingRun,
  Escalation,
  Goal,
  TaskPlan,
  TenantContext,
} from '@pulseos/domain';
import { notFoundError } from '@pulseos/shared';

import type { Clock } from '../ports';

/**
 * "Dashboards trace one goal from request through agents/tools/approval/
 * verification" (§81, Milestone 20) — a real read path over correlation
 * IDs every one of these entities has carried since Milestone 5 (§18),
 * not a new observability backend. A standalone deps type, not an
 * addition to `GoalServiceDeps` — the same reasoning §78/§80 already
 * apply to `WorkServiceDeps`/`AgentServiceDeps`.
 *
 * `AgentRun` itself carries no `correlationId` (only `AgentJob`/
 * `Approval`/`AuditLogEntry` do, §18) — the execution runs a goal's
 * delegated tasks produced are found via the real `AgentJob`s
 * `decideTaskPlanForContext` (§75) enqueues with `correlationId:
 * goal.id`, following each job's own `agentRunId` back-reference. The
 * planning run itself (`proposeGoalPlan`, §75) isn't linked back to its
 * goal by any stored id today — a real, honestly-scoped gap, named in
 * this milestone's own "Explicitly not done" rather than pretended away.
 */
export interface GoalTraceServiceDeps {
  readonly goals: GoalRepositories;
  readonly ai: AiRepositories;
  readonly agentJobs: AgentJobRepository;
  readonly codingRuns: CodingRunRepository;
  readonly clock: Clock;
}

export interface GoalTrace {
  readonly goal: Goal;
  readonly taskPlans: readonly TaskPlan[];
  readonly agentRuns: readonly AgentRun[];
  readonly approvals: readonly Approval[];
  readonly auditLog: readonly AuditLogEntry[];
  readonly codingRuns: readonly CodingRun[];
  readonly escalations: readonly Escalation[];
}

export async function traceGoal(deps: GoalTraceServiceDeps, ctx: TenantContext, goalId: string): Promise<GoalTrace> {
  authorize(ctx, 'goal.read');

  const goal = await deps.goals.goals.findById(ctx, goalId);
  if (goal === null) {
    throw notFoundError(`Goal ${goalId} not found`, { code: 'goal.not_found' });
  }

  const taskPlans = await deps.goals.taskPlans.listByGoal(ctx, goalId);
  const workItemIds = new Set(
    taskPlans.flatMap((plan) => plan.tasks.map((task) => task.workItemId)).filter((id): id is string => id !== null),
  );

  const [delegatedJobs, allAgentRuns, allApprovals, allAuditLog, allEscalations, allCodingRuns] = await Promise.all([
    deps.agentJobs.listByOrganization(ctx),
    deps.ai.agentRuns.listByOrganization(ctx),
    listAllApprovals(deps, ctx),
    deps.ai.auditLog.listByOrganization(ctx),
    deps.goals.escalations.listByOrganization(ctx),
    deps.codingRuns.listByOrganization(ctx),
  ]);

  const jobsForGoal = delegatedJobs.filter((job) => job.correlationId === goalId);
  const agentRunIds = new Set(
    jobsForGoal.map((job) => job.agentRunId).filter((id): id is string => id !== null),
  );

  const agentRuns = allAgentRuns.filter((run) => agentRunIds.has(run.id));
  const approvals = allApprovals.filter(
    (approval) =>
      agentRunIds.has(approval.agentRunId) || (approval.targetId !== null && workItemIds.has(approval.targetId)),
  );
  const relevantCorrelationIds = new Set<string>([goalId, ...agentRunIds]);
  const auditLog = allAuditLog.filter(
    (entry) =>
      relevantCorrelationIds.has(entry.correlationId) ||
      (entry.targetId !== null && workItemIds.has(entry.targetId)),
  );
  const escalations = allEscalations.filter((escalation) => escalation.goalId === goalId);
  const codingRuns = allCodingRuns.filter((run) => workItemIds.has(run.workItemId));

  return { goal, taskPlans, agentRuns, approvals, auditLog, codingRuns, escalations };
}

async function listAllApprovals(deps: GoalTraceServiceDeps, ctx: TenantContext): Promise<readonly Approval[]> {
  const statuses: readonly ApprovalStatus[] = ['PENDING', 'APPROVED', 'REJECTED'];
  const lists = await Promise.all(statuses.map((status) => deps.ai.approvals.listByOrganization(ctx, status)));
  return lists.flat();
}
