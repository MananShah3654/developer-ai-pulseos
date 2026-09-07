import { beforeEach, describe, expect, it } from 'vitest';

import { InMemoryAgentJobRepository } from '@pulseos/database';
import type { Role, TenantContext } from '@pulseos/domain';
import type { EnqueueJobInput, QueueProvider } from '@pulseos/events';

import { fixedClock } from '../ports/clock';
import { sequentialIdGenerator } from '../ports/id-generator';
import { enqueueAgentJobForContext, type AgentJobServiceDeps } from '../services/agent-job-service';

/**
 * MILESTONE 21 REQUIRED TESTS (§82): atomic idempotent enqueue — a
 * concurrent double-enqueue for the same real-world event must produce
 * exactly one stored job — and the optional queue wake-up, called once,
 * only for the job that actually got created.
 */

const NOW = new Date('2026-01-01T00:00:00.000Z');

function ctxFor(roles: Role[], organizationId = 'org_a', userId = 'user_a'): TenantContext {
  return { userId, organizationId, membershipId: `mem_${userId}`, roles };
}

class RecordingQueueProvider implements QueueProvider {
  readonly name = 'recording';
  readonly enqueued: EnqueueJobInput[] = [];

  async enqueue(input: EnqueueJobInput): Promise<void> {
    this.enqueued.push(input);
  }
}

describe('enqueueAgentJobForContext (Milestone 21)', () => {
  let deps: AgentJobServiceDeps;
  let ownerCtx: TenantContext;
  let queue: RecordingQueueProvider;

  beforeEach(() => {
    queue = new RecordingQueueProvider();
    deps = {
      agentJobs: new InMemoryAgentJobRepository(),
      clock: fixedClock(NOW),
      ids: sequentialIdGenerator(),
      queue,
    };
    ownerCtx = ctxFor(['OWNER']);
  });

  it('two concurrent enqueue calls for the same idempotencyKey produce exactly one stored job', async () => {
    const input = {
      jobType: 'test.job',
      payload: {},
      idempotencyKey: 'event:1',
      correlationId: 'corr_1',
    } as const;

    const [first, second] = await Promise.all([
      enqueueAgentJobForContext(deps, ownerCtx, input),
      enqueueAgentJobForContext(deps, ownerCtx, input),
    ]);

    expect(first.id).toBe(second.id);

    const all = await deps.agentJobs.listByOrganization(ownerCtx);
    expect(all).toHaveLength(1);
  });

  it('wakes the queue exactly once, only for the job that actually got created', async () => {
    const input = {
      jobType: 'test.job',
      payload: {},
      idempotencyKey: 'event:2',
      correlationId: 'corr_1',
    } as const;

    await enqueueAgentJobForContext(deps, ownerCtx, input);
    await enqueueAgentJobForContext(deps, ownerCtx, input); // repeat — same key, existing job returned

    expect(queue.enqueued).toHaveLength(1);
    expect(queue.enqueued[0]?.organizationId).toBe(ownerCtx.organizationId);
  });

  it('never calls the queue when none is configured', async () => {
    const depsWithoutQueue: AgentJobServiceDeps = {
      agentJobs: new InMemoryAgentJobRepository(),
      clock: fixedClock(NOW),
      ids: sequentialIdGenerator(),
    };

    const job = await enqueueAgentJobForContext(depsWithoutQueue, ownerCtx, {
      jobType: 'test.job',
      payload: {},
      idempotencyKey: 'event:3',
      correlationId: 'corr_1',
    });

    expect(job.status).toBe('QUEUED'); // real, durable, regardless of the queue wake-up
  });
});
