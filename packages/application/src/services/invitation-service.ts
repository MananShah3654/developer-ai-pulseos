import {
  authorize,
  generateInvitationToken,
  hashInvitationToken,
  type VerifiedIdentity,
} from '@pulseos/auth';
import {
  acceptInvitation as acceptInvitationEntity,
  createInvitation,
  createMembership,
  type Invitation,
  type Membership,
  type Role,
  revokeInvitation as revokeInvitationEntity,
  type TenantContext,
} from '@pulseos/domain';
import { authorizationError, conflictError, notFoundError } from '@pulseos/shared';

import { ensureUserForIdentity, type ServiceDeps } from './identity-service';

export interface InviteMemberInput {
  readonly email: string;
  readonly role: Role;
}

/**
 * Invites someone to the organization (§8).
 *
 * Returns the raw token exactly once, for the caller to put in an email. It is
 * never persisted and cannot be recovered afterwards — only its hash is
 * stored.
 */
export async function inviteMember(
  { repos, clock, ids }: ServiceDeps,
  ctx: TenantContext,
  input: InviteMemberInput,
): Promise<{ invitation: Invitation; token: string }> {
  authorize(ctx, 'members.manage');

  const email = input.email.trim().toLowerCase();
  const existingUser = await repos.users.findByEmail(email);

  if (existingUser !== null) {
    const existingMembership = await repos.memberships.findByUserAndOrganization(
      existingUser.id,
      ctx.organizationId,
    );

    if (existingMembership !== null) {
      throw conflictError(`User ${existingUser.id} is already a member`, {
        code: 'invitation.already_member',
        userMessage: 'That person is already a member of this organization.',
      });
    }
  }

  const { token, tokenHash } = generateInvitationToken();

  const invitation = createInvitation({
    id: ids.next('inv'),
    organizationId: ctx.organizationId,
    email,
    role: input.role,
    tokenHash,
    invitedByUserId: ctx.userId,
    now: clock.now(),
  });

  return { invitation: await repos.invitations.create(ctx, invitation), token };
}

export async function listInvitations(
  { repos }: ServiceDeps,
  ctx: TenantContext,
): Promise<readonly Invitation[]> {
  authorize(ctx, 'members.read');

  return repos.invitations.listByOrganization(ctx);
}

export async function revokeInvitation(
  { repos }: ServiceDeps,
  ctx: TenantContext,
  invitationId: string,
): Promise<Invitation> {
  authorize(ctx, 'members.manage');

  const invitation = await repos.invitations.findById(ctx, invitationId);

  if (invitation === null) {
    throw notFoundError(`Invitation ${invitationId} not found`, {
      code: 'invitation.not_found',
    });
  }

  return repos.invitations.update(ctx, revokeInvitationEntity(invitation));
}

/**
 * Accepts an invitation and creates the membership.
 *
 * Runs WITHOUT a TenantContext by necessity: the invitee is not yet a member,
 * so no context can exist. Three things stand in for one:
 *
 * 1. Possession of the raw token, which is looked up by hash.
 * 2. The domain layer requiring the accepting account's email to match the
 *    invited address — a leaked link is not enough.
 * 3. Expiry, status, and reuse checks in the entity itself.
 *
 * Not atomic across the two writes: the membership is created first, so a
 * failure between them leaves the invitation still PENDING rather than
 * consumed-without-access. Retrying then fails cleanly on the duplicate
 * membership check. Firestore cannot transact these together without moving
 * both into one repository method, which would blur the boundary for a case
 * that self-heals.
 */
export async function acceptInvitationWithToken(
  deps: ServiceDeps,
  identity: VerifiedIdentity,
  token: string,
): Promise<{ membership: Membership; invitation: Invitation }> {
  const { repos, clock, ids } = deps;

  const invitation = await repos.invitations.findByTokenHash(hashInvitationToken(token));

  // An unknown token and a revoked one must be indistinguishable, or the
  // endpoint becomes an oracle for guessing valid invitation tokens.
  if (invitation === null) {
    throw authorizationError('No invitation matches the supplied token', {
      code: 'invitation.token_invalid',
      userMessage: 'This invitation link is not valid.',
    });
  }

  const user = await ensureUserForIdentity(deps, identity);

  // Throws on expiry, reuse, revocation, or an email mismatch.
  const accepted = acceptInvitationEntity(invitation, {
    userId: user.id,
    userEmail: identity.email,
    now: clock.now(),
  });

  const membership = await repos.memberships.create(
    createMembership({
      id: ids.next('mem'),
      organizationId: invitation.organizationId,
      userId: user.id,
      role: invitation.role,
      invitedByUserId: invitation.invitedByUserId,
      now: clock.now(),
    }),
  );

  return { membership, invitation: await repos.invitations.save(accepted) };
}
