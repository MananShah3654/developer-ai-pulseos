import { assertTenantOwned } from '@pulseos/auth';
import { type AgentJob, type AgentJobStatus, isEligibleToLease, leaseAgentJob, type TenantContext } from '@pulseos/domain';
import { Timestamp, type Firestore } from 'firebase-admin/firestore';

import type { AgentJobRepositories, AgentJobRepository } from '../repositories/agent-job-ports';
import { agentJobConverter } from './agent-job-converters';
import { AGENT_JOB_COLLECTIONS, getFirestoreDb } from './firestore-client';
import { FirestoreTenantStore } from './firestore-work-repositories';

/** Firestore durable-runtime repository (§76). Same isolation guarantees as `firestore-goal-repositories.ts`, except `listEligibleForLease` — see its `@precontext` justification in `agent-job-ports.ts`. */
export class FirestoreAgentJobRepository
  extends FirestoreTenantStore<AgentJob>
  implements AgentJobRepository
{
  constructor(db: Firestore) {
    super(db, AGENT_JOB_COLLECTIONS.agentJobs, agentJobConverter, 'agentJob');
  }

  async findByIdempotencyKey(ctx: TenantContext, idempotencyKey: string): Promise<AgentJob | null> {
    const [job] = await this.runQuery(this.scoped(ctx).where('idempotencyKey', '==', idempotencyKey).limit(1));
    return job ?? null;
  }

  /** The `organizationSlugs` lock-document pattern (`firestore-repositories.ts`), applied to job idempotency keys (§82, Milestone 21) — see the port's own doc comment for why this replaced a racy read-then-create. */
  async createIfAbsentByIdempotencyKey(ctx: TenantContext, job: AgentJob): Promise<AgentJob> {
    assertTenantOwned(ctx, job, 'agentJob');

    const lockRef = this.db
      .collection(AGENT_JOB_COLLECTIONS.agentJobIdempotencyKeys)
      .doc(`${ctx.organizationId}:${job.idempotencyKey}`);
    const jobRef = this.db.collection(this.collection).doc(job.id);

    return this.db.runTransaction(async (tx) => {
      const lockSnapshot = await tx.get(lockRef);

      if (lockSnapshot.exists) {
        const existingJobId = lockSnapshot.data()?.['agentJobId'] as string | undefined;

        if (existingJobId !== undefined) {
          const existingSnapshot = await tx.get(this.db.collection(this.collection).doc(existingJobId));
          const existingData = existingSnapshot.exists ? existingSnapshot.data() : undefined;

          if (existingData !== undefined) {
            return this.converter.fromDoc(existingSnapshot.id, existingData);
          }
        }
      }

      tx.create(lockRef, { agentJobId: job.id });
      tx.create(jobRef, this.converter.toDoc(job));

      return job;
    });
  }

  async listByOrganization(ctx: TenantContext, status?: AgentJobStatus): Promise<readonly AgentJob[]> {
    let query = this.scoped(ctx).orderBy('updatedAt', 'desc');
    if (status !== undefined) query = query.where('status', '==', status);

    return this.runQuery(query);
  }

  async listEligibleForLease(now: Date, limit = 20): Promise<readonly AgentJob[]> {
    const nowTs = Timestamp.fromDate(now);
    const base = this.db.collection(this.collection);

    const [queued, orphaned] = await Promise.all([
      this.runQuery(base.where('status', '==', 'QUEUED').where('scheduledAt', '<=', nowTs).limit(limit)),
      this.runQuery(
        base.where('status', 'in', ['LEASED', 'RUNNING']).where('leaseExpiresAt', '<=', nowTs).limit(limit),
      ),
    ]);

    return [...queued, ...orphaned]
      .sort((left, right) => left.scheduledAt.getTime() - right.scheduledAt.getTime())
      .slice(0, limit);
  }

  /** Re-verifies eligibility against the job's current stored state and writes the lease atomically (§82, Milestone 21) — see the port's own doc comment for why this replaced a racy peek-then-`update`. */
  async tryLease(
    jobId: string,
    now: Date,
    leaseOwner: string,
    leaseDurationMs: number,
    attemptId: string,
  ): Promise<AgentJob | null> {
    const ref = this.db.collection(this.collection).doc(jobId);

    return this.db.runTransaction(async (tx) => {
      const snapshot = await tx.get(ref);
      if (!snapshot.exists) return null;

      const data = snapshot.data();
      if (data === undefined) return null;

      const current = this.converter.fromDoc(snapshot.id, data);
      if (!isEligibleToLease(current, now)) return null;

      const leased = leaseAgentJob(current, attemptId, leaseOwner, leaseDurationMs, now);
      tx.set(ref, this.converter.toDoc(leased), { merge: true });

      return leased;
    });
  }
}

export function createFirestoreAgentJobRepositories(db: Firestore = getFirestoreDb()): AgentJobRepositories {
  return { agentJobs: new FirestoreAgentJobRepository(db) };
}
