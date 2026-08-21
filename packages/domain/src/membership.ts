import { conflictError } from '@pulseos/shared';

import type { Role } from './role';

export const MEMBERSHIP_STATUSES = ['ACTIVE', 'SUSPENDED'] as const;
export type MembershipStatus = (typeof MEMBERSHIP_STATUSES)[number];

/** Binds a user to an organization with a role. The tenancy join table. */
export interface Membership {
  readonly id: string;
  readonly organizationId: string;
  readonly userId: string;
  readonly role: Role;
  readonly status: MembershipStatus;
  readonly invitedByUserId: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface CreateMembershipInput {
  id: string;
  organizationId: string;
  userId: string;
  role: Role;
  invitedByUserId?: string | null;
  now: Date;
}

export function createMembership({
  id,
  organizationId,
  userId,
  role,
  invitedByUserId = null,
  now,
}: CreateMembershipInput): Membership {
  return {
    id,
    organizationId,
    userId,
    role,
    status: 'ACTIVE',
    invitedByUserId,
    createdAt: now,
    updatedAt: now,
  };
}

/** The creator of an organization becomes its OWNER (Milestone 1 scope). */
export function createOwnerMembership(
  input: Omit<CreateMembershipInput, 'role' | 'invitedByUserId'>,
): Membership {
  return createMembership({ ...input, role: 'OWNER' });
}

/**
 * An organization must always retain at least one active OWNER. Every
 * transition that could remove the last one routes through this guard, so
 * the rule cannot be forgotten at a call site.
 */
export function assertNotLastActiveOwner(
  membership: Membership,
  organizationMemberships: readonly Membership[],
): void {
  if (membership.role !== 'OWNER' || membership.status !== 'ACTIVE') return;

  const otherActiveOwners = organizationMemberships.filter(
    (candidate) =>
      candidate.id !== membership.id &&
      candidate.organizationId === membership.organizationId &&
      candidate.role === 'OWNER' &&
      candidate.status === 'ACTIVE',
  );

  if (otherActiveOwners.length === 0) {
    throw conflictError(`Membership ${membership.id} is the last active owner`, {
      code: 'membership.last_owner',
      userMessage: 'This is the only owner of the organization. Make someone else an owner first.',
    });
  }
}

export function changeMembershipRole(
  membership: Membership,
  role: Role,
  organizationMemberships: readonly Membership[],
  now: Date,
): Membership {
  if (membership.role === role) return membership;

  if (role !== 'OWNER') {
    assertNotLastActiveOwner(membership, organizationMemberships);
  }

  return { ...membership, role, updatedAt: now };
}

export function suspendMembership(
  membership: Membership,
  organizationMemberships: readonly Membership[],
  now: Date,
): Membership {
  if (membership.status === 'SUSPENDED') return membership;

  assertNotLastActiveOwner(membership, organizationMemberships);

  return { ...membership, status: 'SUSPENDED', updatedAt: now };
}

export function activateMembership(membership: Membership, now: Date): Membership {
  if (membership.status === 'ACTIVE') return membership;

  return { ...membership, status: 'ACTIVE', updatedAt: now };
}

/** Only an ACTIVE membership may produce a TenantContext. */
export function isActiveMembership(membership: Membership): boolean {
  return membership.status === 'ACTIVE';
}
