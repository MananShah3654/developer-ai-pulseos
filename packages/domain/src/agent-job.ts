import { conflictError } from '@pulseos/shared';

/**
 * `AgentJob` (§76, Milestone 15) — durable, resumable execution outside an
 * HTTP request. Holds no logic of its own beyond state transitions; the
 * runtime (`workers/event-processing`) that leases and retries jobs is
 * what makes "survives a worker restart" true, by reading everything it
 * needs back out of this entity rather than keeping it in memory.
 */

export const AGENT_JOB_STATUSES = [
  'QUEUED',
  'LEASED',
  'RUNNING',
  'WAITING_APPROVAL',
  'SUCCEEDED',
  'FAILED',
  'CANCELLED',
  'DEAD_LETTERED',
] as const;
export type AgentJobStatus = (typeof AGENT_JOB_STATUSES)[number];

export interface Checkpoint {
  readonly id: string;
  readonly label: string;
  readonly data: Readonly<Record<string, unknown>>;
  readonly at: Date;
}

export type RunAttemptOutcome = 'SUCCEEDED' | 'FAILED' | 'TIMED_OUT' | null;

export interface RunAttempt {
  readonly id: string;
  readonly attemptNumber: number;
  readonly startedAt: Date;
  readonly endedAt: Date | null;
  readonly outcome: RunAttemptOutcome;
  readonly errorMessage: string | null;
}

export interface AgentJob {
  readonly id: string;
  readonly organizationId: string;
  readonly jobType: string;
  readonly payload: Readonly<Record<string, unknown>>;
  readonly idempotencyKey: string;
  readonly status: AgentJobStatus;
  readonly attempts: readonly RunAttempt[];
  readonly checkpoints: readonly Checkpoint[];
  readonly maxAttempts: number;
  readonly leaseOwner: string | null;
  readonly leaseExpiresAt: Date | null;
  readonly scheduledAt: Date;
  readonly correlationId: string;
  readonly approvalId: string | null;
  readonly agentRunId: string | null;
  readonly result: unknown | null;
  readonly errorMessage: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface CreateAgentJobInput {
  id: string;
  organizationId: string;
  jobType: string;
  payload: Readonly<Record<string, unknown>>;
  idempotencyKey: string;
  maxAttempts?: number;
  scheduledAt?: Date;
  correlationId: string;
  now: Date;
}

export function createAgentJob({
  id,
  organizationId,
  jobType,
  payload,
  idempotencyKey,
  maxAttempts = 3,
  scheduledAt,
  correlationId,
  now,
}: CreateAgentJobInput): AgentJob {
  return {
    id,
    organizationId,
    jobType,
    payload,
    idempotencyKey,
    status: 'QUEUED',
    attempts: [],
    checkpoints: [],
    maxAttempts,
    leaseOwner: null,
    leaseExpiresAt: null,
    scheduledAt: scheduledAt ?? now,
    correlationId,
    approvalId: null,
    agentRunId: null,
    result: null,
    errorMessage: null,
    createdAt: now,
    updatedAt: now,
  };
}

/** True for an orphaned lease — its owner crashed or was killed before finishing, so a new worker may safely reclaim it. */
export function isLeaseExpired(job: AgentJob, now: Date): boolean {
  return job.leaseExpiresAt !== null && job.leaseExpiresAt.getTime() <= now.getTime();
}

/** A job is eligible to be leased when it is freshly `QUEUED` and due, or its previous lease has expired. */
export function isEligibleToLease(job: AgentJob, now: Date): boolean {
  if (job.scheduledAt.getTime() > now.getTime()) return false;
  if (job.status === 'QUEUED') return true;
  if ((job.status === 'LEASED' || job.status === 'RUNNING') && isLeaseExpired(job, now)) return true;

  return false;
}

export function leaseAgentJob(
  job: AgentJob,
  attemptId: string,
  leaseOwner: string,
  leaseDurationMs: number,
  now: Date,
): AgentJob {
  const attempt: RunAttempt = {
    id: attemptId,
    attemptNumber: job.attempts.length + 1,
    startedAt: now,
    endedAt: null,
    outcome: null,
    errorMessage: null,
  };

  return {
    ...job,
    status: 'RUNNING',
    leaseOwner,
    leaseExpiresAt: new Date(now.getTime() + leaseDurationMs),
    attempts: [...job.attempts, attempt],
    updatedAt: now,
  };
}

export function recordAgentJobCheckpoint(
  job: AgentJob,
  checkpointId: string,
  label: string,
  data: Readonly<Record<string, unknown>>,
  now: Date,
): AgentJob {
  return {
    ...job,
    checkpoints: [...job.checkpoints, { id: checkpointId, label, data, at: now }],
    updatedAt: now,
  };
}

function endCurrentAttempt(job: AgentJob, outcome: RunAttemptOutcome, errorMessage: string | null, now: Date): readonly RunAttempt[] {
  if (job.attempts.length === 0) return job.attempts;

  return job.attempts.map((attempt, index) =>
    index === job.attempts.length - 1 ? { ...attempt, endedAt: now, outcome, errorMessage } : attempt,
  );
}

export function succeedAgentJob(job: AgentJob, result: unknown, now: Date): AgentJob {
  return {
    ...job,
    status: 'SUCCEEDED',
    attempts: endCurrentAttempt(job, 'SUCCEEDED', null, now),
    leaseOwner: null,
    leaseExpiresAt: null,
    result,
    errorMessage: null,
    updatedAt: now,
  };
}

/** Stops the runtime touching this job until `resumeAgentJob` is called explicitly — never retried or leased while waiting. */
export function waitAgentJobForApproval(job: AgentJob, approvalId: string, now: Date): AgentJob {
  return {
    ...job,
    status: 'WAITING_APPROVAL',
    attempts: endCurrentAttempt(job, null, null, now),
    leaseOwner: null,
    leaseExpiresAt: null,
    approvalId,
    updatedAt: now,
  };
}

/**
 * Resumes a job once its approval is decided — a no-op if it is not
 * currently `WAITING_APPROVAL`, so a duplicate resume call (e.g. a
 * retried webhook) cannot resume the same job twice.
 */
export function resumeAgentJob(job: AgentJob, now: Date): AgentJob {
  if (job.status !== 'WAITING_APPROVAL') return job;

  return { ...job, status: 'QUEUED', approvalId: null, scheduledAt: now, updatedAt: now };
}

const BASE_BACKOFF_MS = 30_000;

/** A retryable failure under `maxAttempts` is rescheduled with exponential backoff; otherwise the job is dead-lettered — permanently, never auto-retried again. */
export function failAgentJobAttempt(
  job: AgentJob,
  errorMessage: string,
  retryable: boolean,
  now: Date,
): AgentJob {
  const attempts = endCurrentAttempt(job, 'FAILED', errorMessage, now);
  const canRetry = retryable && attempts.length < job.maxAttempts;

  if (canRetry) {
    const backoffMs = BASE_BACKOFF_MS * 2 ** (attempts.length - 1);

    return {
      ...job,
      status: 'QUEUED',
      attempts,
      leaseOwner: null,
      leaseExpiresAt: null,
      scheduledAt: new Date(now.getTime() + backoffMs),
      errorMessage,
      updatedAt: now,
    };
  }

  return {
    ...job,
    status: 'DEAD_LETTERED',
    attempts,
    leaseOwner: null,
    leaseExpiresAt: null,
    errorMessage,
    updatedAt: now,
  };
}

export function cancelAgentJob(job: AgentJob, now: Date): AgentJob {
  if (job.status === 'SUCCEEDED' || job.status === 'FAILED' || job.status === 'DEAD_LETTERED') {
    throw conflictError(`Agent job ${job.id} is already terminal (${job.status})`, {
      code: 'agent_job.already_terminal',
      details: { agentJobId: job.id, status: job.status },
    });
  }

  return { ...job, status: 'CANCELLED', leaseOwner: null, leaseExpiresAt: null, updatedAt: now };
}
