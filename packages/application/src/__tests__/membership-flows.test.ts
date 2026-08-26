import { beforeEach, describe, expect, it } from 'vitest';

import type { VerifiedIdentity } from '@pulseos/auth';
import { createInMemoryRepositories, type Repositories } from '@pulseos/database';
import type { TenantContext, User } from '@pulseos/domain';
import { AppError } from '@pulseos/shared';

import { fixedClock, sequentialIdGenerator } from '../ports';
import { ensureUserForIdentity, type ServiceDeps } from '../services/identity-service';
import {
  acceptInvitationWithToken,
  inviteMember,
  listInvitations,
  revokeInvitation,
} from '../services/invitation-service';
import { changeMemberRole, listMembers, suspendMember } from '../services/membership-service';
import { createOrganizationForUser } from '../services/organization-service';

const NOW = new Date('2026-01-01T00:00:00.000Z');

function identity(authUid: string, email: string): VerifiedIdentity {
  return { authUid, email, emailVerified: true, displayName: null, photoUrl: null };
}

function contextFor(user: User, organizationId: string, membershipId: string): TenantContext {
  return { userId: user.id, organizationId, membershipId, roles: ['OWNER'] };
}

describe('membership flows', () => {
  let repos: Repositories;
  let deps: ServiceDeps;
  let ownerA: User;
  let ctxA: TenantContext;
  let orgAId: string;

  beforeEach(async () => {
    repos = createInMemoryRepositories();
    deps = { repos, clock: fixedClock(NOW), ids: sequentialIdGenerator() };

    ownerA = await ensureUserForIdentity(deps, identity('firebase_a', 'owner@alpha.example'));

    const created = await createOrganizationForUser(deps, ownerA, { name: 'Alpha Industries' });
    orgAId = created.organization.id;
    ctxA = contextFor(ownerA, orgAId, created.ownerMembership.id);
  });

  describe('organization creation', () => {
    it('makes the creator an active owner', async () => {
      const members = await listMembers(deps, ctxA);

      expect(members).toHaveLength(1);
      expect(members[0]?.role).toBe('OWNER');
      expect(members[0]?.status).toBe('ACTIVE');
      expect(members[0]?.userId).toBe(ownerA.id);
    });

    it('reuses the user record on a second sign-in', async () => {
      const again = await ensureUserForIdentity(
        deps,
        identity('firebase_a', 'owner@alpha.example'),
      );

      expect(again.id).toBe(ownerA.id);
    });
  });

  describe('authorization', () => {
    it('refuses to list members without members.read', async () => {
      const clientCtx: TenantContext = { ...ctxA, roles: ['CLIENT'] };

      await expect(listMembers(deps, clientCtx)).rejects.toThrowError(/Missing permission/);
    });

    it('refuses to invite without members.manage', async () => {
      const managerCtx: TenantContext = { ...ctxA, roles: ['MANAGER'] };

      await expect(
        inviteMember(deps, managerCtx, { email: 'dev@alpha.example', role: 'DEVELOPER' }),
      ).rejects.toThrowError(/Missing permission/);
    });

    it('checks permission before doing any work', async () => {
      const developerCtx: TenantContext = { ...ctxA, roles: ['DEVELOPER'] };

      await expect(
        inviteMember(deps, developerCtx, { email: 'x@alpha.example', role: 'QA' }),
      ).rejects.toThrowError(AppError);

      expect(await repos.invitations.listByOrganization(ctxA)).toHaveLength(0);
    });
  });

  describe('invitations', () => {
    it('returns the raw token once and stores only its hash', async () => {
      const { invitation, token } = await inviteMember(deps, ctxA, {
        email: 'Dev@Alpha.example',
        role: 'DEVELOPER',
      });

      expect(token).toHaveLength(43);
      expect(invitation.tokenHash).not.toBe(token);
      expect(invitation.email).toBe('dev@alpha.example');

      const stored = await repos.invitations.findById(ctxA, invitation.id);
      expect(JSON.stringify(stored)).not.toContain(token);
    });

    it('refuses to invite an existing member', async () => {
      await expect(
        inviteMember(deps, ctxA, { email: 'owner@alpha.example', role: 'QA' }),
      ).rejects.toThrowError(/already a member/);
    });

    it('accepts an invitation and creates the membership with the invited role', async () => {
      const { token } = await inviteMember(deps, ctxA, {
        email: 'dev@alpha.example',
        role: 'DEVELOPER',
      });

      const { membership, invitation } = await acceptInvitationWithToken(
        deps,
        identity('firebase_dev', 'dev@alpha.example'),
        token,
      );

      expect(membership.organizationId).toBe(orgAId);
      expect(membership.role).toBe('DEVELOPER');
      expect(invitation.status).toBe('ACCEPTED');
      expect(await listMembers(deps, ctxA)).toHaveLength(2);
    });

    it('refuses a leaked link used by a different account', async () => {
      const { token } = await inviteMember(deps, ctxA, {
        email: 'dev@alpha.example',
        role: 'DEVELOPER',
      });

      await expect(
        acceptInvitationWithToken(deps, identity('firebase_x', 'attacker@evil.example'), token),
      ).rejects.toThrowError(/different address/);

      expect(await listMembers(deps, ctxA)).toHaveLength(1);
    });

    it('refuses a token that matches nothing, without revealing why', async () => {
      const error = await acceptInvitationWithToken(
        deps,
        identity('firebase_x', 'x@alpha.example'),
        'not-a-real-token',
      ).catch((caught: AppError) => caught);

      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).category).toBe('AUTHORIZATION_ERROR');
      expect((error as AppError).toPublicJSON().error.message).toBe(
        'This invitation link is not valid.',
      );
    });

    it('refuses to reuse an accepted invitation', async () => {
      const { token } = await inviteMember(deps, ctxA, {
        email: 'dev@alpha.example',
        role: 'DEVELOPER',
      });

      await acceptInvitationWithToken(deps, identity('firebase_dev', 'dev@alpha.example'), token);

      await expect(
        acceptInvitationWithToken(deps, identity('firebase_dev2', 'dev@alpha.example'), token),
      ).rejects.toThrowError(/already accepted/);
    });

    it('refuses a revoked invitation', async () => {
      const { invitation, token } = await inviteMember(deps, ctxA, {
        email: 'dev@alpha.example',
        role: 'DEVELOPER',
      });

      await revokeInvitation(deps, ctxA, invitation.id);

      const error = await acceptInvitationWithToken(
        deps,
        identity('firebase_dev', 'dev@alpha.example'),
        token,
      ).catch((caught: AppError) => caught);

      // The internal message names the invitation; the client-visible one
      // does not.
      expect((error as AppError).message).toMatch(/revoked/);
      expect((error as AppError).toPublicJSON().error.message).toBe(
        'This invitation is no longer valid.',
      );
    });

    it('lists invitations only for the context organization', async () => {
      await inviteMember(deps, ctxA, { email: 'dev@alpha.example', role: 'DEVELOPER' });

      expect(await listInvitations(deps, ctxA)).toHaveLength(1);
    });
  });

  describe('role changes', () => {
    async function addDeveloper() {
      const { token } = await inviteMember(deps, ctxA, {
        email: 'dev@alpha.example',
        role: 'DEVELOPER',
      });

      const { membership } = await acceptInvitationWithToken(
        deps,
        identity('firebase_dev', 'dev@alpha.example'),
        token,
      );

      return membership;
    }

    it('promotes a member', async () => {
      const developer = await addDeveloper();
      const updated = await changeMemberRole(deps, ctxA, developer.id, 'MANAGER');

      expect(updated.role).toBe('MANAGER');
    });

    it('refuses to change your own role', async () => {
      await expect(changeMemberRole(deps, ctxA, ctxA.membershipId, 'QA')).rejects.toThrowError(
        /own role/,
      );
    });

    it('refuses to suspend yourself', async () => {
      await expect(suspendMember(deps, ctxA, ctxA.membershipId)).rejects.toThrowError(/themselves/);
    });

    it('suspends a member', async () => {
      const developer = await addDeveloper();

      expect((await suspendMember(deps, ctxA, developer.id)).status).toBe('SUSPENDED');
    });
  });

  describe('cross-tenant access', () => {
    let ctxB: TenantContext;
    let memberBId: string;

    beforeEach(async () => {
      const ownerB = await ensureUserForIdentity(
        deps,
        identity('firebase_b', 'owner@beta.example'),
      );
      const createdB = await createOrganizationForUser(deps, ownerB, { name: 'Beta Corp' });

      ctxB = contextFor(ownerB, createdB.organization.id, createdB.ownerMembership.id);
      memberBId = createdB.ownerMembership.id;
    });

    it('refuses to change a role in another organization', async () => {
      await expect(changeMemberRole(deps, ctxA, memberBId, 'CLIENT')).rejects.toThrowError(
        /Cross-tenant membership/,
      );
    });

    it('refuses to suspend a member of another organization', async () => {
      await expect(suspendMember(deps, ctxA, memberBId)).rejects.toThrowError(
        /Cross-tenant membership/,
      );
    });

    it('never shows another organization members', async () => {
      await inviteMember(deps, ctxA, { email: 'dev@alpha.example', role: 'DEVELOPER' });

      const membersA = await listMembers(deps, ctxA);
      const membersB = await listMembers(deps, ctxB);

      expect(membersA.every((member) => member.organizationId === ctxA.organizationId)).toBe(true);
      expect(membersB.every((member) => member.organizationId === ctxB.organizationId)).toBe(true);
      expect(membersB).toHaveLength(1);
    });

    it('refuses to see another organization invitations', async () => {
      await inviteMember(deps, ctxA, { email: 'dev@alpha.example', role: 'DEVELOPER' });

      expect(await listInvitations(deps, ctxB)).toHaveLength(0);
    });
  });
});
