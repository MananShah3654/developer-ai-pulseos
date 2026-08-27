import type { AgentRun, ApprovalStatus, AuditLogEntry, TenantContext } from '@pulseos/domain';
import type { Approval } from '@pulseos/domain';

/**
 * Repository interfaces for AI orchestration (§25, §23, §24).
 *
 * Every method is tenant-scoped, same convention as `work-ports.ts`: there is
 * no legitimate reason to read an agent run, approval, or audit entry before
 * a `TenantContext` exists.
 */

export interface AgentRunRepository {
  create(ctx: TenantContext, run: AgentRun): Promise<AgentRun>;
  findById(ctx: TenantContext, id: string): Promise<AgentRun | null>;
  update(ctx: TenantContext, run: AgentRun): Promise<AgentRun>;
  /** Most recent first — powers a simple "recent AI activity" view. */
  listByOrganization(ctx: TenantContext, limit?: number): Promise<readonly AgentRun[]>;
}

export interface ApprovalRepository {
  create(ctx: TenantContext, approval: Approval): Promise<Approval>;
  findById(ctx: TenantContext, id: string): Promise<Approval | null>;
  update(ctx: TenantContext, approval: Approval): Promise<Approval>;
  listByOrganization(ctx: TenantContext, status?: ApprovalStatus): Promise<readonly Approval[]>;
}

export interface AuditLogRepository {
  create(ctx: TenantContext, entry: AuditLogEntry): Promise<AuditLogEntry>;
  /** Most recent first. */
  listByOrganization(ctx: TenantContext, limit?: number): Promise<readonly AuditLogEntry[]>;
}

export interface AiRepositories {
  agentRuns: AgentRunRepository;
  approvals: ApprovalRepository;
  auditLog: AuditLogRepository;
}
