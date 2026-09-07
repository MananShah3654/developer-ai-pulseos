import type { AgentJob, AgentJobStatus, TenantContext } from '@pulseos/domain';

/** Repository interface for the durable agent-job runtime (§76, Milestone 15). */
export interface AgentJobRepository {
  create(ctx: TenantContext, job: AgentJob): Promise<AgentJob>;
  findById(ctx: TenantContext, id: string): Promise<AgentJob | null>;
  update(ctx: TenantContext, job: AgentJob): Promise<AgentJob>;
  findByIdempotencyKey(ctx: TenantContext, idempotencyKey: string): Promise<AgentJob | null>;
  listByOrganization(ctx: TenantContext, status?: AgentJobStatus): Promise<readonly AgentJob[]>;

  /**
   * Atomic create-or-return-existing on `job.idempotencyKey` (§82,
   * Milestone 21) — replaces the old `findByIdempotencyKey` + `create`
   * two-step, which raced two concurrent callers of the same real-world
   * event into creating two jobs for one key. Always returns the job
   * that ended up actually stored for that key: the one just passed in,
   * or a racing caller's, whichever won.
   */
  createIfAbsentByIdempotencyKey(ctx: TenantContext, job: AgentJob): Promise<AgentJob>;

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

  /**
   * @precontext Same cross-organization reach as `listEligibleForLease`
   * above, for the same reason — this is the runtime leasing a job it
   * already found eligible, not a tenant-scoped read. Atomically
   * re-verifies eligibility against the job's *current* stored state
   * and writes the lease in one step (§82, Milestone 21) — replaces the
   * old peek-then-separately-`update` leasing, which let two workers
   * racing `runWorkerOnce` both pass the peek before either wrote,
   * letting the second `update` silently clobber the first. Returns
   * `null` if the job is no longer eligible (another worker won the
   * race, or its lease already expired again) — the caller should
   * treat that exactly like "nothing eligible this cycle."
   */
  tryLease(
    jobId: string,
    now: Date,
    leaseOwner: string,
    leaseDurationMs: number,
    attemptId: string,
  ): Promise<AgentJob | null>;
}

export interface AgentJobRepositories {
  agentJobs: AgentJobRepository;
}
