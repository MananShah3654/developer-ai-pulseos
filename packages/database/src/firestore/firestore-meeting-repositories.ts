import type { Commitment, CommitmentStatus, Meeting, TenantContext } from '@pulseos/domain';
import type { Firestore } from 'firebase-admin/firestore';

import type {
  CommitmentRepository,
  MeetingRepositories,
  MeetingRepository,
} from '../repositories/meeting-ports';
import { getFirestoreDb, MEETING_COLLECTIONS } from './firestore-client';
import { FirestoreTenantStore } from './firestore-work-repositories';
import { commitmentConverter, meetingConverter } from './meeting-converters';

/** Firestore meeting and commitment repositories (§13, §31). Same isolation guarantees as `firestore-work-repositories.ts`. */

export class FirestoreMeetingRepository
  extends FirestoreTenantStore<Meeting>
  implements MeetingRepository
{
  constructor(db: Firestore) {
    super(db, MEETING_COLLECTIONS.meetings, meetingConverter, 'meeting');
  }

  async listByOrganization(ctx: TenantContext): Promise<readonly Meeting[]> {
    return this.runQuery(this.scoped(ctx));
  }
}

export class FirestoreCommitmentRepository
  extends FirestoreTenantStore<Commitment>
  implements CommitmentRepository
{
  constructor(db: Firestore) {
    super(db, MEETING_COLLECTIONS.commitments, commitmentConverter, 'commitment');
  }

  async listByOrganization(
    ctx: TenantContext,
    status?: CommitmentStatus,
  ): Promise<readonly Commitment[]> {
    let query = this.scoped(ctx);
    if (status !== undefined) query = query.where('status', '==', status);

    return this.runQuery(query);
  }
}

export function createFirestoreMeetingRepositories(
  db: Firestore = getFirestoreDb(),
): MeetingRepositories {
  return {
    meetings: new FirestoreMeetingRepository(db),
    commitments: new FirestoreCommitmentRepository(db),
  };
}
