import type { Commitment, CommitmentStatus, Meeting, TenantContext } from '@pulseos/domain';

/** Repository interfaces for meeting upload and commitments (§10, §13, §31). */

export interface MeetingRepository {
  create(ctx: TenantContext, meeting: Meeting): Promise<Meeting>;
  findById(ctx: TenantContext, id: string): Promise<Meeting | null>;
  update(ctx: TenantContext, meeting: Meeting): Promise<Meeting>;
  listByOrganization(ctx: TenantContext): Promise<readonly Meeting[]>;
}

export interface CommitmentRepository {
  create(ctx: TenantContext, commitment: Commitment): Promise<Commitment>;
  findById(ctx: TenantContext, id: string): Promise<Commitment | null>;
  update(ctx: TenantContext, commitment: Commitment): Promise<Commitment>;
  listByOrganization(ctx: TenantContext, status?: CommitmentStatus): Promise<readonly Commitment[]>;
}

export interface MeetingRepositories {
  meetings: MeetingRepository;
  commitments: CommitmentRepository;
}
