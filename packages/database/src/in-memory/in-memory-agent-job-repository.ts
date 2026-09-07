import {
  type AgentJob,
  type AgentJobStatus,
  isEligibleToLease,
  leaseAgentJob,
  type TenantContext,
} from '@pulseos/domain';

import type { AgentJobRepositories, AgentJobRepository } from '../repositories/agent-job-ports';
import { clone, InMemoryTenantStore } from './in-memory-work-repositories';

/** In-memory durable-runtime repository (§76). TEST AND LOCAL DEVELOPMENT ONLY. */
export class InMemoryAgentJobRepository
  extends InMemoryTenantStore<AgentJob>
  implements AgentJobRepository
{
  constructor() {
    super('agentJob');
  }

  async findByIdempotencyKey(ctx: TenantContext, idempotencyKey: string): Promise<AgentJob | null> {
    return this.all(ctx).find((job) => job.idempotencyKey === idempotencyKey) ?? null;
  }

  /**
   * No `await` between the read and the write below — under Node's
   * single-threaded event loop, an `async` function with no internal
   * `await` runs its whole body before yielding control back, so two
   * concurrent callers (`Promise.all([...])`) cannot interleave between
   * this check and this set (§82, Milestone 21).
   */
  async createIfAbsentByIdempotencyKey(ctx: TenantContext, job: AgentJob): Promise<AgentJob> {
    const existing = [...this.items.values()].find(
      (candidate) => candidate.organizationId === ctx.organizationId && candidate.idempotencyKey === job.idempotencyKey,
    );
    if (existing !== undefined) return clone(existing);

    this.items.set(job.id, clone(job));
    return clone(job);
  }

  async listByOrganization(ctx: TenantContext, status?: AgentJobStatus): Promise<readonly AgentJob[]> {
    return this.all(ctx)
      .filter((job) => status === undefined || job.status === status)
      .sort((left, right) => right.updatedAt.getTime() - left.updatedAt.getTime());
  }

  async listEligibleForLease(now: Date, limit = 20): Promise<readonly AgentJob[]> {
    return [...this.items.values()]
      .filter((job) => isEligibleToLease(job, now))
      .sort((left, right) => left.scheduledAt.getTime() - right.scheduledAt.getTime())
      .slice(0, limit)
      .map(clone);
  }

  /** No `await` between the eligibility re-check and the lease write — see `createIfAbsentByIdempotencyKey` above for why that makes this atomic under concurrent callers (§82, Milestone 21). */
  async tryLease(
    jobId: string,
    now: Date,
    leaseOwner: string,
    leaseDurationMs: number,
    attemptId: string,
  ): Promise<AgentJob | null> {
    const current = this.items.get(jobId);
    if (current === undefined || !isEligibleToLease(current, now)) return null;

    const leased = leaseAgentJob(current, attemptId, leaseOwner, leaseDurationMs, now);
    this.items.set(jobId, clone(leased));
    return clone(leased);
  }
}

export function createInMemoryAgentJobRepositories(): AgentJobRepositories {
  return { agentJobs: new InMemoryAgentJobRepository() };
}
