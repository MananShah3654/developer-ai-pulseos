import { type AgentJob, type AgentJobStatus, isEligibleToLease, type TenantContext } from '@pulseos/domain';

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
}

export function createInMemoryAgentJobRepositories(): AgentJobRepositories {
  return { agentJobs: new InMemoryAgentJobRepository() };
}
