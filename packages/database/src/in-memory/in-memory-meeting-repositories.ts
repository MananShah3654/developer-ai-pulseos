import type { Commitment, CommitmentStatus, Meeting, TenantContext } from '@pulseos/domain';

import type {
  CommitmentRepository,
  MeetingRepositories,
  MeetingRepository,
} from '../repositories/meeting-ports';
import { InMemoryTenantStore } from './in-memory-work-repositories';

/**
 * In-memory meeting and commitment repositories (§10, §13, §31).
 *
 * TEST AND LOCAL DEVELOPMENT ONLY — same labeling as `in-memory-work-repositories.ts`.
 */

export class InMemoryMeetingRepository
  extends InMemoryTenantStore<Meeting>
  implements MeetingRepository
{
  constructor() {
    super('meeting');
  }

  async listByOrganization(ctx: TenantContext): Promise<readonly Meeting[]> {
    return this.all(ctx);
  }
}

export class InMemoryCommitmentRepository
  extends InMemoryTenantStore<Commitment>
  implements CommitmentRepository
{
  constructor() {
    super('commitment');
  }

  async listByOrganization(
    ctx: TenantContext,
    status?: CommitmentStatus,
  ): Promise<readonly Commitment[]> {
    return this.all(ctx).filter(
      (commitment) => status === undefined || commitment.status === status,
    );
  }
}

export function createInMemoryMeetingRepositories(): MeetingRepositories {
  return {
    meetings: new InMemoryMeetingRepository(),
    commitments: new InMemoryCommitmentRepository(),
  };
}
