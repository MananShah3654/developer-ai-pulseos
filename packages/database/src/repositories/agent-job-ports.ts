import type { AgentJob, AgentJobStatus, TenantContext } from '@pulseos/domain';

/** Repository interface for the durable agent-job runtime (§76, Milestone 15). */
export interface AgentJobRepository {
  create(ctx: TenantContext, job: AgentJob): Promise<AgentJob>;
  findById(ctx: TenantContext, id: string): Promise<AgentJob | null>;
  update(ctx: TenantContext, job: AgentJob): Promise<AgentJob>;
  findByIdempotencyKey(ctx: TenantContext, idempotencyKey: string): Promise<AgentJob | null>;
  listByOrganization(ctx: TenantContext, status?: AgentJobStatus): Promise<readonly AgentJob[]>;

  /**
   * @precontext The worker polling loop scans for eligible jobs across
   * every organization — that IS its job, the same way `findBySlug`
   * resolves a URL before membership can even be checked. Returns full
   * `AgentJob` records; grants no elevated access, since each job's own
   * `organizationId` is what the runtime then scopes every subsequent
   * write back to, and the job itself was only ever created by an
   * already-authorized action (§76).
   */
  listEligibleForLease(now: Date, limit?: number): Promise<readonly AgentJob[]>;
}

export interface AgentJobRepositories {
  agentJobs: AgentJobRepository;
}
