import { type Clock, type IdGenerator, raiseEscalation } from '@pulseos/application';
import type {
  AgentJobRepository,
  AgentRepositories,
  CodingRunRepository,
  GitHubRepositories,
  GoalRepositories,
  IntegrationRepositories,
  OrganizationBudgetRepository,
} from '@pulseos/database';
import type { AiRepositories } from '@pulseos/database';
import type { WorkRepositories } from '@pulseos/database';
import type { CodingRuntimeProvider } from '@pulseos/integrations-coding-runtime';
import type { ObjectStorage } from '@pulseos/storage';
import {
  type AgentJob,
  failAgentJobAttempt,
  isEligibleToLease,
  isOrganizationBudgetExceeded,
  recordAgentJobCheckpoint,
  succeedAgentJob,
  type TenantContext,
  waitAgentJobForApproval,
} from '@pulseos/domain';
import { AppError } from '@pulseos/shared';

/**
 * `enqueueAgentJobForContext`/`resumeAgentJobForContext`/
 * `cancelAgentJobForContext` live in `@pulseos/application`
 * (`agent-job-service.ts`), not here — `@pulseos/ai`'s
 * `write-orchestrator.ts` needs to resume a waiting job from the generic
 * `Approval` decision path, and it already depends on
 * `@pulseos/application`, never on this worker package. This module only
 * owns the leasing/retry/execution loop.
 */

/**
 * The durable agent-job runtime (§76, Milestone 15). Holds no state of its
 * own — every fact it needs lives in the persisted `AgentJob`, which is
 * what makes "survives a worker restart" true by construction: a fresh
 * `AgentJobRuntimeDeps` pointed at the same repository picks up exactly
 * where a crashed one left off, including reclaiming an orphaned lease.
 */
export interface AgentJobRuntimeDeps {
  readonly agentJobs: AgentJobRepository;
  readonly agents: AgentRepositories;
  readonly goals: GoalRepositories;
  readonly work: WorkRepositories;
  readonly ai: AiRepositories;
  readonly integrations: IntegrationRepositories;
  readonly github: GitHubRepositories;
  readonly codingRuns: CodingRunRepository;
  readonly codingRuntime: CodingRuntimeProvider;
  readonly storage: ObjectStorage;
  readonly organizationBudgets: OrganizationBudgetRepository;
  readonly clock: Clock;
  readonly ids: IdGenerator;
}

export type ExecutorOutcome =
  | { readonly kind: 'SUCCEEDED'; readonly result: unknown }
  | { readonly kind: 'WAITING_APPROVAL'; readonly approvalId: string }
  | { readonly kind: 'FAILED'; readonly errorMessage: string; readonly retryable: boolean };

export interface AgentJobExecutorContext {
  readonly job: AgentJob;
  readonly ctx: TenantContext;
  /** Persists a durable checkpoint immediately — a crash right after this call still has it saved. */
  checkpoint(label: string, data: Record<string, unknown>, opts?: { agentRunId?: string }): Promise<void>;
}

export type AgentJobExecutor = (
  deps: AgentJobRuntimeDeps,
  execCtx: AgentJobExecutorContext,
) => Promise<ExecutorOutcome>;

/**
 * No real user initiated this run — a job only ever exists because an
 * already-authorized action enqueued it (e.g. `decideTaskPlanForContext`,
 * which required `goal.manage` + `work.create`). Empty `roles` is
 * deliberate: this identity can satisfy tenant-ownership checks
 * (`assertTenantOwned`, scoped to the job's own `organizationId`) but can
 * never pass an `authorize()` permission check — if an executor
 * accidentally routed through an authorize()-gated service function, it
 * fails closed rather than silently running with elevated privilege.
 */
export function systemContextForJob(job: AgentJob): TenantContext {
  return { userId: 'system', organizationId: job.organizationId, membershipId: 'system', roles: [] };
}

const LEASE_DURATION_MS = 5 * 60 * 1000;

/** Counts this AgentDefinition's jobs created in the last 24h against its daily budget (§74/§76) — real, deterministic, request-count only (cost-based tracking depends on the still-open token-usage gap, §54/Milestone 12). */
async function isWithinDailyBudget(
  deps: AgentJobRuntimeDeps,
  ctx: TenantContext,
  agentDefinitionId: string,
  now: Date,
): Promise<boolean> {
  const definition = await deps.agents.agentDefinitions.findById(ctx, agentDefinitionId);
  const limit = definition?.budget.maxRequestsPerDay;
  if (limit === null || limit === undefined) return true;

  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const allJobs = await deps.agentJobs.listByOrganization(ctx);
  const recentCount = allJobs.filter(
    (job) => job.payload['agentDefinitionId'] === agentDefinitionId && job.createdAt.getTime() >= dayAgo.getTime(),
  ).length;

  return recentCount < limit;
}

/** The organization-level hard-stop (§81, Milestone 20) — one level above the per-agent check above. Counts every job created this calendar month, regardless of which employee it belongs to. */
async function isWithinOrganizationBudget(deps: AgentJobRuntimeDeps, ctx: TenantContext, now: Date): Promise<boolean> {
  const budget = await deps.organizationBudgets.findByOrganization(ctx);
  if (budget === null || budget.maxRequestsPerMonth === null) return true;

  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const allJobs = await deps.agentJobs.listByOrganization(ctx);
  const requestsThisMonth = allJobs.filter((job) => job.createdAt.getTime() >= monthStart.getTime()).length;

  return !isOrganizationBudgetExceeded(budget, requestsThisMonth);
}

/**
 * A paused (or retired, or already-deleted) `AgentDefinition` blocks the
 * *next* lease (§82, Milestone 21) — an already-`RUNNING` job already
 * past this check is not interrupted mid-flight; pausing stops new
 * work, not in-flight work. Assignment creation already refuses a
 * paused employee (`coding-orchestrator.ts`'s activation check); this
 * closes the matching gap on the runtime side, which previously only
 * checked budget before leasing.
 */
async function isEmployeeAvailableToLease(
  deps: AgentJobRuntimeDeps,
  ctx: TenantContext,
  agentDefinitionId: string,
): Promise<boolean> {
  const definition = await deps.agents.agentDefinitions.findById(ctx, agentDefinitionId);
  return definition?.status === 'ACTIVE';
}

/**
 * Raises a real, human-resolved `Escalation` when a job exhausts every
 * retry and its `correlationId` resolves to a real `Goal` (§75/§82,
 * Milestone 21) — scoped to goal-delegated jobs only; see §82's own
 * write-up for why a `WorkItem`-correlated job (e.g. a standalone
 * coding assignment) is not covered here. A no-op for a job that is
 * not `DEAD_LETTERED`, or whose `correlationId` is not a real goal.
 */
async function escalateIfDeadLettered(
  deps: AgentJobRuntimeDeps,
  ctx: TenantContext,
  job: AgentJob,
): Promise<void> {
  if (job.status !== 'DEAD_LETTERED') return;

  const goal = await deps.goals.goals.findById(ctx, job.correlationId);
  if (goal === null) return;

  const plannedTaskId = typeof job.payload['plannedTaskId'] === 'string' ? job.payload['plannedTaskId'] : null;

  await raiseEscalation(
    deps,
    ctx,
    goal.id,
    `Job ${job.id} (${job.jobType}) exhausted all ${job.maxAttempts} attempt(s): ${job.errorMessage ?? 'unknown error'}`,
    plannedTaskId,
  );
}

/**
 * Leases and runs at most one eligible job. Call this repeatedly (a poll
 * loop, or once per Cloud Tasks push) — it returns `null` when nothing is
 * eligible rather than blocking.
 */
export async function runWorkerOnce(
  deps: AgentJobRuntimeDeps,
  executors: Readonly<Record<string, AgentJobExecutor>>,
  workerId: string,
): Promise<AgentJob | null> {
  const now = deps.clock.now();
  const [candidate] = await deps.agentJobs.listEligibleForLease(now, 1);
  if (candidate === undefined || !isEligibleToLease(candidate, now)) return null;

  const ctx = systemContextForJob(candidate);

  if (!(await isWithinOrganizationBudget(deps, ctx, now))) {
    return null; // stays QUEUED — tried again next month, or once the budget is raised
  }

  const agentDefinitionId = candidate.payload['agentDefinitionId'];
  if (typeof agentDefinitionId === 'string') {
    if (!(await isWithinDailyBudget(deps, ctx, agentDefinitionId, now))) {
      return null; // stays QUEUED — tried again on a future poll, once budget frees up
    }
    if (!(await isEmployeeAvailableToLease(deps, ctx, agentDefinitionId))) {
      return null; // stays QUEUED — tried again once the employee is un-paused
    }
  }

  // Atomically re-verifies eligibility against the job's *current* stored
  // state and writes the lease in one step (§82, Milestone 21) — the
  // peeked `candidate` above may already be stale by the time every
  // check above finishes, so this is the actual race-closing write, not
  // the peek.
  const leased = await deps.agentJobs.tryLease(candidate.id, now, workerId, LEASE_DURATION_MS, deps.ids.next('attempt'));
  if (leased === null) return null; // another worker won the race, or the lease expired again

  let current = leased;

  const executor = executors[current.jobType];
  if (executor === undefined) {
    current = failAgentJobAttempt(
      current,
      `No executor registered for job type "${current.jobType}"`,
      false,
      deps.clock.now(),
    );
    current = await deps.agentJobs.update(ctx, current);
    await escalateIfDeadLettered(deps, ctx, current);
    return current;
  }

  const checkpoint: AgentJobExecutorContext['checkpoint'] = async (label, data, opts) => {
    current = recordAgentJobCheckpoint(current, deps.ids.next('chk'), label, data, deps.clock.now());
    if (opts?.agentRunId !== undefined) current = { ...current, agentRunId: opts.agentRunId };
    current = await deps.agentJobs.update(ctx, current);
  };

  try {
    const outcome = await executor(deps, { job: current, ctx, checkpoint });
    const finishedAt = deps.clock.now();

    if (outcome.kind === 'SUCCEEDED') {
      current = succeedAgentJob(current, outcome.result, finishedAt);
    } else if (outcome.kind === 'WAITING_APPROVAL') {
      current = waitAgentJobForApproval(current, outcome.approvalId, finishedAt);
    } else {
      current = failAgentJobAttempt(current, outcome.errorMessage, outcome.retryable, finishedAt);
    }
  } catch (error) {
    current = failAgentJobAttempt(current, AppError.from(error).message, true, deps.clock.now());
  }

  current = await deps.agentJobs.update(ctx, current);
  await escalateIfDeadLettered(deps, ctx, current);
  return current;
}
