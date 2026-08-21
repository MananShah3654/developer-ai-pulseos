import { conflictError, validationError } from '@pulseos/shared';

import type { Role } from './role';
import { assertValidEmail } from './validation';

export const INVITATION_STATUSES = ['PENDING', 'ACCEPTED', 'REVOKED'] as const;
export type InvitationStatus = (typeof INVITATION_STATUSES)[number];

/**
 * An invitation to join an organization with a given role (§8).
 *
 * Only the *hash* of the invitation token is stored. The raw token exists
 * once, in the invitation email — a database read must not be enough to
 * accept someone else's invitation.
 *
 * Expiry is derived from `expiresAt` rather than stored as a status, so an
 * invitation cannot be left stale by a job that failed to run.
 */
export interface Invitation {
  readonly id: string;
  readonly organizationId: string;
  readonly email: string;
  readonly role: Role;
  readonly status: InvitationStatus;
  readonly tokenHash: string;
  readonly expiresAt: Date;
  readonly invitedByUserId: string;
  readonly createdAt: Date;
  readonly acceptedAt: Date | null;
  readonly acceptedByUserId: string | null;
}

export const DEFAULT_INVITATION_TTL_DAYS = 7;

export interface CreateInvitationInput {
  id: string;
  organizationId: string;
  email: string;
  role: Role;
  tokenHash: string;
  invitedByUserId: string;
  now: Date;
  ttlDays?: number;
}

export function createInvitation({
  id,
  organizationId,
  email,
  role,
  tokenHash,
  invitedByUserId,
  now,
  ttlDays = DEFAULT_INVITATION_TTL_DAYS,
}: CreateInvitationInput): Invitation {
  if (tokenHash.trim().length === 0) {
    throw validationError('Invitation token hash is required', {
      code: 'invitation.token_hash_missing',
    });
  }

  return {
    id,
    organizationId,
    email: assertValidEmail(email),
    role,
    status: 'PENDING',
    tokenHash,
    expiresAt: new Date(now.getTime() + ttlDays * 24 * 60 * 60 * 1000),
    invitedByUserId,
    createdAt: now,
    acceptedAt: null,
    acceptedByUserId: null,
  };
}

export function isInvitationExpired(invitation: Invitation, now: Date): boolean {
  return invitation.expiresAt.getTime() <= now.getTime();
}

export function isInvitationAcceptable(invitation: Invitation, now: Date): boolean {
  return invitation.status === 'PENDING' && !isInvitationExpired(invitation, now);
}

export interface AcceptInvitationInput {
  userId: string;
  /** Email on the accepting account, to prove it matches the invited address. */
  userEmail: string;
  now: Date;
}

/**
 * Accepts a pending invitation.
 *
 * The accepting account's email must match the invited address: otherwise a
 * leaked link would let any signed-in user join an organization they were
 * never invited to.
 */
export function acceptInvitation(
  invitation: Invitation,
  { userId, userEmail, now }: AcceptInvitationInput,
): Invitation {
  if (invitation.status === 'ACCEPTED') {
    throw conflictError(`Invitation ${invitation.id} was already accepted`, {
      code: 'invitation.already_accepted',
      userMessage: 'This invitation has already been used.',
    });
  }

  if (invitation.status === 'REVOKED') {
    throw conflictError(`Invitation ${invitation.id} was revoked`, {
      code: 'invitation.revoked',
      userMessage: 'This invitation is no longer valid.',
    });
  }

  if (isInvitationExpired(invitation, now)) {
    throw conflictError(
      `Invitation ${invitation.id} expired at ${invitation.expiresAt.toISOString()}`,
      {
        code: 'invitation.expired',
        userMessage: 'This invitation has expired. Ask for a new one.',
      },
    );
  }

  if (assertValidEmail(userEmail) !== invitation.email) {
    throw conflictError(`Invitation ${invitation.id} was issued to a different address`, {
      code: 'invitation.email_mismatch',
      userMessage: 'This invitation was sent to a different email address.',
    });
  }

  return {
    ...invitation,
    status: 'ACCEPTED',
    acceptedAt: now,
    acceptedByUserId: userId,
  };
}

export function revokeInvitation(invitation: Invitation): Invitation {
  if (invitation.status === 'ACCEPTED') {
    throw conflictError(`Invitation ${invitation.id} was already accepted`, {
      code: 'invitation.already_accepted',
      userMessage: 'This invitation has already been used and cannot be revoked.',
    });
  }

  return { ...invitation, status: 'REVOKED' };
}
