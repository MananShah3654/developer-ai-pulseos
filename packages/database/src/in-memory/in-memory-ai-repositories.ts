import type {
  AgentRun,
  Approval,
  ApprovalStatus,
  AuditLogEntry,
  TenantContext,
} from '@pulseos/domain';

import type {
  AgentRunRepository,
  AiRepositories,
  ApprovalRepository,
  AuditLogRepository,
} from '../repositories/ai-ports';
import { InMemoryTenantStore } from './in-memory-work-repositories';

/**
 * In-memory AI orchestration repositories (§25, §23, §24).
 *
 * TEST AND LOCAL DEVELOPMENT ONLY — same labeling as `in-memory-work-repositories.ts`.
 */

export class InMemoryAgentRunRepository
  extends InMemoryTenantStore<AgentRun>
  implements AgentRunRepository
{
  constructor() {
    super('agentRun');
  }

  async listByOrganization(ctx: TenantContext, limit = 20): Promise<readonly AgentRun[]> {
    return this.all(ctx)
      .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime())
      .slice(0, limit);
  }
}

export class InMemoryApprovalRepository
  extends InMemoryTenantStore<Approval>
  implements ApprovalRepository
{
  constructor() {
    super('approval');
  }

  async listByOrganization(
    ctx: TenantContext,
    status?: ApprovalStatus,
  ): Promise<readonly Approval[]> {
    return this.all(ctx)
      .filter((approval) => status === undefined || approval.status === status)
      .sort((left, right) => right.requestedAt.getTime() - left.requestedAt.getTime());
  }
}

/**
 * Audit entries are append-only — `AuditLogRepository` has no `update`, so
 * this reuses the tenant store only for its `create` guard (id collision +
 * `assertTenantOwned`) and its own listing.
 */
export class InMemoryAuditLogRepository
  extends InMemoryTenantStore<AuditLogEntry>
  implements AuditLogRepository
{
  constructor() {
    super('auditLog');
  }

  async listByOrganization(ctx: TenantContext, limit = 50): Promise<readonly AuditLogEntry[]> {
    return this.all(ctx)
      .sort((left, right) => right.timestamp.getTime() - left.timestamp.getTime())
      .slice(0, limit);
  }
}

export function createInMemoryAiRepositories(): AiRepositories {
  return {
    agentRuns: new InMemoryAgentRunRepository(),
    approvals: new InMemoryApprovalRepository(),
    auditLog: new InMemoryAuditLogRepository(),
  };
}
