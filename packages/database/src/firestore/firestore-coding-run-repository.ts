import type { CodingRun, CodingRunStatus, TenantContext } from '@pulseos/domain';
import type { Firestore } from 'firebase-admin/firestore';

import type { CodingRunRepositories, CodingRunRepository } from '../repositories/coding-run-ports';
import { codingRunConverter } from './coding-run-converters';
import { CODING_RUN_COLLECTIONS, getFirestoreDb } from './firestore-client';
import { FirestoreTenantStore } from './firestore-work-repositories';

/** Firestore coding-run repository (§77). Same isolation guarantees as `firestore-agent-job-repository.ts`. */
export class FirestoreCodingRunRepository
  extends FirestoreTenantStore<CodingRun>
  implements CodingRunRepository
{
  constructor(db: Firestore) {
    super(db, CODING_RUN_COLLECTIONS.codingRuns, codingRunConverter, 'codingRun');
  }

  async listByOrganization(ctx: TenantContext, status?: CodingRunStatus): Promise<readonly CodingRun[]> {
    let query = this.scoped(ctx).orderBy('updatedAt', 'desc');
    if (status !== undefined) query = query.where('status', '==', status);

    return this.runQuery(query);
  }

  async listByWorkItem(ctx: TenantContext, workItemId: string): Promise<readonly CodingRun[]> {
    return this.runQuery(
      this.scoped(ctx).where('workItemId', '==', workItemId).orderBy('updatedAt', 'desc'),
    );
  }
}

export function createFirestoreCodingRunRepositories(
  db: Firestore = getFirestoreDb(),
): CodingRunRepositories {
  return { codingRuns: new FirestoreCodingRunRepository(db) };
}
