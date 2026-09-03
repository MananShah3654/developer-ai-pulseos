import { describe, expect, it } from 'vitest';

import {
  cancelAgentJob,
  createAgentJob,
  failAgentJobAttempt,
  isEligibleToLease,
  isLeaseExpired,
  leaseAgentJob,
  recordAgentJobCheckpoint,
  resumeAgentJob,
  succeedAgentJob,
  waitAgentJobForApproval,
} from '../agent-job';

const NOW = new Date('2026-01-01T00:00:00.000Z');
const LATER = new Date('2026-01-01T00:10:00.000Z');

function baseJob() {
  return createAgentJob({
    id: 'job_1',
    organizationId: 'org_1',
    jobType: 'plannedTask.execute',
    payload: { plannedTaskId: 'task_1' },
    idempotencyKey: 'plannedTask:task_1',
    correlationId: 'goal_1',
    now: NOW,
  });
}

describe('createAgentJob', () => {
  it('starts QUEUED, due immediately, with no attempts or checkpoints', () => {
    const job = baseJob();

    expect(job.status).toBe('QUEUED');
    expect(job.attempts).toEqual([]);
    expect(job.checkpoints).toEqual([]);
    expect(job.scheduledAt).toEqual(NOW);
    expect(job.maxAttempts).toBe(3);
  });
});

describe('leasing', () => {
  it('leaseAgentJob moves to RUNNING, sets a lease, and starts attempt 1', () => {
    const leased = leaseAgentJob(baseJob(), 'attempt_1', 'worker-a', 60_000, NOW);

    expect(leased.status).toBe('RUNNING');
    expect(leased.leaseOwner).toBe('worker-a');
    expect(leased.leaseExpiresAt).toEqual(new Date(NOW.getTime() + 60_000));
    expect(leased.attempts).toHaveLength(1);
    expect(leased.attempts[0]?.attemptNumber).toBe(1);
  });

  it('isEligibleToLease is true for a fresh QUEUED job that is due', () => {
    expect(isEligibleToLease(baseJob(), NOW)).toBe(true);
  });

  it('isEligibleToLease is false for a job scheduled in the future', () => {
    const scheduled = createAgentJob({ ...baseJobInput(), scheduledAt: LATER });
    expect(isEligibleToLease(scheduled, NOW)).toBe(false);
  });

  it('isLeaseExpired / isEligibleToLease reclaim an orphaned lease — this is what "survives a worker restart" means', () => {
    const leased = leaseAgentJob(baseJob(), 'attempt_1', 'worker-a', 60_000, NOW);

    expect(isLeaseExpired(leased, LATER)).toBe(true); // LATER is 10 minutes after a 60s lease
    expect(isEligibleToLease(leased, LATER)).toBe(true);
    expect(isEligibleToLease(leased, NOW)).toBe(false); // not yet expired
  });
});

describe('checkpoints', () => {
  it('recordAgentJobCheckpoint appends without touching earlier ones', () => {
    let job = baseJob();
    job = recordAgentJobCheckpoint(job, 'chk_1', 'phase-one', { foo: 'bar' }, NOW);
    job = recordAgentJobCheckpoint(job, 'chk_2', 'phase-two', {}, LATER);

    expect(job.checkpoints).toHaveLength(2);
    expect(job.checkpoints[0]).toEqual({ id: 'chk_1', label: 'phase-one', data: { foo: 'bar' }, at: NOW });
    expect(job.checkpoints[1]?.label).toBe('phase-two');
  });
});

describe('succeeding, waiting, and resuming', () => {
  it('succeedAgentJob ends the current attempt and clears the lease', () => {
    const leased = leaseAgentJob(baseJob(), 'attempt_1', 'worker-a', 60_000, NOW);
    const succeeded = succeedAgentJob(leased, { ok: true }, LATER);

    expect(succeeded.status).toBe('SUCCEEDED');
    expect(succeeded.result).toEqual({ ok: true });
    expect(succeeded.leaseOwner).toBeNull();
    expect(succeeded.attempts[0]?.outcome).toBe('SUCCEEDED');
    expect(succeeded.attempts[0]?.endedAt).toEqual(LATER);
  });

  it('waitAgentJobForApproval stops the job without recording a pass/fail outcome for the attempt', () => {
    const leased = leaseAgentJob(baseJob(), 'attempt_1', 'worker-a', 60_000, NOW);
    const waiting = waitAgentJobForApproval(leased, 'appr_1', LATER);

    expect(waiting.status).toBe('WAITING_APPROVAL');
    expect(waiting.approvalId).toBe('appr_1');
    expect(waiting.leaseOwner).toBeNull();
    expect(waiting.attempts[0]?.outcome).toBeNull();
  });

  it('resumeAgentJob moves WAITING_APPROVAL back to QUEUED', () => {
    const leased = leaseAgentJob(baseJob(), 'attempt_1', 'worker-a', 60_000, NOW);
    const waiting = waitAgentJobForApproval(leased, 'appr_1', LATER);
    const resumed = resumeAgentJob(waiting, LATER);

    expect(resumed.status).toBe('QUEUED');
    expect(resumed.approvalId).toBeNull();
  });

  it('resumeAgentJob is a no-op on a job that is not WAITING_APPROVAL — a duplicate resume cannot resume twice', () => {
    const job = baseJob();
    const resumed = resumeAgentJob(job, LATER);

    expect(resumed).toBe(job); // same reference — genuinely untouched
  });
});

describe('retry and dead-lettering', () => {
  it('a retryable failure under maxAttempts is requeued with backoff, not dead-lettered', () => {
    const leased = leaseAgentJob(baseJob(), 'attempt_1', 'worker-a', 60_000, NOW);
    const failed = failAgentJobAttempt(leased, 'transient error', true, LATER);

    expect(failed.status).toBe('QUEUED');
    expect(failed.scheduledAt.getTime()).toBeGreaterThan(LATER.getTime());
    expect(failed.attempts[0]?.outcome).toBe('FAILED');
  });

  it('exhausting maxAttempts dead-letters the job even if the failure was retryable', () => {
    let job = baseJob();
    for (let attempt = 0; attempt < job.maxAttempts; attempt += 1) {
      job = leaseAgentJob(job, `attempt_${attempt + 1}`, 'worker-a', 60_000, NOW);
      job = failAgentJobAttempt(job, 'still failing', true, NOW);
    }

    expect(job.status).toBe('DEAD_LETTERED');
    expect(job.attempts).toHaveLength(job.maxAttempts);
  });

  it('a non-retryable failure dead-letters immediately, even on the first attempt', () => {
    const leased = leaseAgentJob(baseJob(), 'attempt_1', 'worker-a', 60_000, NOW);
    const failed = failAgentJobAttempt(leased, 'permanent error', false, LATER);

    expect(failed.status).toBe('DEAD_LETTERED');
  });
});

describe('cancellation', () => {
  it('cancels a non-terminal job', () => {
    const cancelled = cancelAgentJob(baseJob(), NOW);
    expect(cancelled.status).toBe('CANCELLED');
  });

  it('refuses to cancel an already-terminal job', () => {
    const leased = leaseAgentJob(baseJob(), 'attempt_1', 'worker-a', 60_000, NOW);
    const succeeded = succeedAgentJob(leased, null, LATER);

    expect(() => cancelAgentJob(succeeded, LATER)).toThrowError();
  });
});

function baseJobInput() {
  return {
    id: 'job_2',
    organizationId: 'org_1',
    jobType: 'plannedTask.execute',
    payload: {},
    idempotencyKey: 'plannedTask:task_2',
    correlationId: 'goal_1',
    now: NOW,
  };
}
