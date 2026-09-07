import { authorize } from '@pulseos/auth';
import type { AgentJobRepository } from '@pulseos/database';
import { type AgentJob, cancelAgentJob, resumeAgentJob, type TenantContext } from '@pulseos/domain';
import type { QueueProvider } from '@pulseos/events';
import { notFoundError } from '@pulseos/shared';

import type { Clock, IdGenerator } from '../ports';

/**
 * The non-execution half of the durable agent-job runtime (§76,
 * Milestone 15) — enqueue, resume, cancel, read. The actual leasing/
 * retry/checkpoint loop (`runWorkerOnce`) lives in
 * `@pulseos/worker-event-processing`, which depends on this package, not
 * the other way around — keeping this here is what lets `@pulseos/ai`'s
 * `write-orchestrator.ts` resume a waiting job from the same generic
 * `Approval` decision path every other action type already uses, without
 * `@pulseos/ai` ever depending on the worker package.
 */
export interface AgentJobServiceDeps {
  readonly agentJobs: AgentJobRepository;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  /** Optional (§82, Milestone 21) — a wake-up hint only. The poll loop (`listEligibleForLease`) is the real delivery guarantee, since the job is always durably persisted before this is ever called; a missing or failing queue never strands a job. */
  readonly queue?: QueueProvider;
}

export interface EnqueueAgentJobServiceInput {
  readonly jobType: string;
  readonly payload: Readonly<Record<string, unknown>>;
  readonly idempotencyKey: string;
  readonly correlationId: string;
  readonly maxAttempts?: number;
  readonly scheduledAt?: Date;
}

/**
 * Deduplicated by `idempotencyKey` — a repeated enqueue for the same
 * real-world action returns the existing job rather than creating a
 * second one, atomically (`createIfAbsentByIdempotencyKey`, §82,
 * Milestone 21 — replaces a racy separate read-then-create). Not
 * permission-gated beyond the caller already being authorized for
 * whatever triggered it (a side effect of an already-authorized
 * action, not a new entry point — same reasoning `raiseEscalation`
 * uses).
 */
export async function enqueueAgentJobForContext(
  deps: AgentJobServiceDeps,
  ctx: TenantContext,
  input: EnqueueAgentJobServiceInput,
): Promise<AgentJob> {
  const now = deps.clock.now();
  const job: AgentJob = {
    id: deps.ids.next('job'),
    organizationId: ctx.organizationId,
    jobType: input.jobType,
    payload: input.payload,
    idempotencyKey: input.idempotencyKey,
    status: 'QUEUED',
    attempts: [],
    checkpoints: [],
    maxAttempts: input.maxAttempts ?? 3,
    leaseOwner: null,
    leaseExpiresAt: null,
    scheduledAt: input.scheduledAt ?? now,
    correlationId: input.correlationId,
    approvalId: null,
    agentRunId: null,
    result: null,
    errorMessage: null,
    createdAt: now,
    updatedAt: now,
  };

  const stored = await deps.agentJobs.createIfAbsentByIdempotencyKey(ctx, job);

  // Only wake a worker for the job that actually got created here — a
  // racing caller's already-stored job already had its own enqueue call.
  if (stored.id === job.id && deps.queue !== undefined) {
    await deps.queue.enqueue({
      jobId: stored.id,
      organizationId: stored.organizationId,
      scheduledAt: stored.scheduledAt,
    });
  }

  return stored;
}

export async function getAgentJob(deps: AgentJobServiceDeps, ctx: TenantContext, id: string): Promise<AgentJob> {
  authorize(ctx, 'goal.read');

  const job = await deps.agentJobs.findById(ctx, id);
  if (job === null) {
    throw notFoundError(`Agent job ${id} not found`, { code: 'agent_job.not_found' });
  }

  return job;
}

export async function listAgentJobs(
  deps: AgentJobServiceDeps,
  ctx: TenantContext,
): Promise<readonly AgentJob[]> {
  authorize(ctx, 'goal.read');

  return deps.agentJobs.listByOrganization(ctx);
}

/**
 * Resumes a `WAITING_APPROVAL` job — called once, from the same
 * `Approval` decision path that resolves every other action type. A
 * duplicate call is a no-op (`resumeAgentJob` only acts on a job actually
 * `WAITING_APPROVAL`), so a retried resume cannot resume the same job
 * twice. Not permission-gated here — the caller (`executeApproval`)
 * already required `approval.review` to reach this point.
 */
export async function resumeAgentJobForContext(
  deps: AgentJobServiceDeps,
  ctx: TenantContext,
  jobId: string,
): Promise<AgentJob> {
  const job = await deps.agentJobs.findById(ctx, jobId);
  if (job === null) {
    throw notFoundError(`Agent job ${jobId} not found`, { code: 'agent_job.not_found' });
  }

  const resumed = resumeAgentJob(job, deps.clock.now());
  return deps.agentJobs.update(ctx, resumed);
}

export async function cancelAgentJobForContext(
  deps: AgentJobServiceDeps,
  ctx: TenantContext,
  jobId: string,
): Promise<AgentJob> {
  authorize(ctx, 'goal.manage');

  const job = await getAgentJob(deps, ctx, jobId);
  const cancelled = cancelAgentJob(job, deps.clock.now());

  return deps.agentJobs.update(ctx, cancelled);
}
