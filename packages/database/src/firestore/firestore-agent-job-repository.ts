import type { AgentJob, AgentJobStatus, TenantContext } from '@pulseos/domain';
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
}

export function createFirestoreAgentJobRepositories(db: Firestore = getFirestoreDb()): AgentJobRepositories {
  return { agentJobs: new FirestoreAgentJobRepository(db) };
}
