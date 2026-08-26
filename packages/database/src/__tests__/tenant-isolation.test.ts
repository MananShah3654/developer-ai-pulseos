import { beforeEach, describe, expect, it } from 'vitest';

import {
  createInvitation,
  createMembership,
  createOrganization,
  createOwnerMembership,
  createUser,
  type Invitation,
  type Membership,
  type Organization,
  type TenantContext,
} from '@pulseos/domain';
import { AppError } from '@pulseos/shared';

import { createInMemoryRepositories } from '../in-memory/in-memory-repositories';
import type { Repositories } from '../repositories/ports';

const NOW = new Date('2026-01-01T00:00:00.000Z');

/**
 * Repository-level half of the Milestone 1 exit criterion: a context scoped
 * to org A must not be able to read or write org B's data through any
 * repository method. The route-level half lands with the API in T9.
 */
describe('tenant isolation', () => {
  let repos: Repositories;
  let orgA: Organization;
  let orgB: Organization;
  let ctxA: TenantContext;
  let ctxB: TenantContext;
  let membershipB: Membership;
  let invitationB: Invitation;

  beforeEach(async () => {
    repos = createInMemoryRepositories();

    orgA = createOrganization({
      id: 'org_a',
      name: 'Alpha Industries',
      createdByUserId: 'user_a',
      now: NOW,
    });
    orgB = createOrganization({
      id: 'org_b',
      name: 'Beta Corp',
      createdByUserId: 'user_b',
      now: NOW,
    });

    const ownerA = createOwnerMembership({
      id: 'mem_a',
      organizationId: orgA.id,
      userId: 'user_a',
      now: NOW,
    });
    const ownerB = createOwnerMembership({
      id: 'mem_b',
      organizationId: orgB.id,
      userId: 'user_b',
      now: NOW,
    });

    await repos.organizations.createWithOwner(orgA, ownerA);
    await repos.organizations.createWithOwner(orgB, ownerB);

    membershipB = createMembership({
      id: 'mem_b_dev',
      organizationId: orgB.id,
      userId: 'user_b_dev',
      role: 'DEVELOPER',
      now: NOW,
    });
    await repos.memberships.create(membershipB);

    ctxA = { userId: 'user_a', organizationId: orgA.id, membershipId: ownerA.id, roles: ['OWNER'] };
    ctxB = { userId: 'user_b', organizationId: orgB.id, membershipId: ownerB.id, roles: ['OWNER'] };

    invitationB = createInvitation({
      id: 'inv_b',
      organizationId: orgB.id,
      email: 'invitee@beta.example',
      role: 'QA',
      tokenHash: 'hash_b',
      invitedByUserId: 'user_b',
      now: NOW,
    });
    await repos.invitations.create(ctxB, invitationB);
  });

  describe('reads', () => {
    it('refuses to load another tenant organization by id', async () => {
      await expect(repos.organizations.findById(ctxA, orgB.id)).rejects.toThrowError(AppError);
    });

    it('refuses to load another tenant membership by id', async () => {
      await expect(repos.memberships.findById(ctxA, membershipB.id)).rejects.toThrowError(
        /Cross-tenant membership/,
      );
    });

    it('refuses to load another tenant invitation by id', async () => {
      await expect(repos.invitations.findById(ctxA, invitationB.id)).rejects.toThrowError(
        /Cross-tenant invitation/,
      );
    });

    it('lists only the context tenant members', async () => {
      const members = await repos.memberships.listByOrganization(ctxA);

      expect(members).toHaveLength(1);
      expect(members.every((member) => member.organizationId === orgA.id)).toBe(true);
    });

    it('lists only the context tenant invitations', async () => {
      expect(await repos.invitations.listByOrganization(ctxA)).toHaveLength(0);
      expect(await repos.invitations.listByOrganization(ctxB)).toHaveLength(1);
    });
  });

  describe('writes', () => {
    it('refuses to update another tenant organization', async () => {
      await expect(
        repos.organizations.update(ctxA, { ...orgB, name: 'Owned By Alpha Now' }),
      ).rejects.toThrowError(/Cross-tenant organization/);
    });

    it('refuses to escalate a role in another tenant', async () => {
      await expect(
        repos.memberships.update(ctxA, { ...membershipB, role: 'OWNER' }),
      ).rejects.toThrowError(/Cross-tenant membership/);
    });

    it('refuses to write an invitation into another tenant', async () => {
      const forged = createInvitation({
        id: 'inv_forged',
        organizationId: orgB.id,
        email: 'attacker@alpha.example',
        role: 'OWNER',
        tokenHash: 'hash_forged',
        invitedByUserId: 'user_a',
        now: NOW,
      });

      await expect(repos.invitations.create(ctxA, forged)).rejects.toThrowError(
        /Cross-tenant invitation/,
      );
    });

    it('leaves the target tenant unchanged after a rejected write', async () => {
      await expect(
        repos.memberships.update(ctxA, { ...membershipB, role: 'OWNER' }),
      ).rejects.toThrow();

      const unchanged = await repos.memberships.findById(ctxB, membershipB.id);
      expect(unchanged?.role).toBe('DEVELOPER');
    });
  });

  describe('pre-context lookups', () => {
    it('resolves a slug without granting access', async () => {
      // Slug lookup is public routing information; membership is what grants
      // access, and org A's context still cannot read org B.
      expect(await repos.organizations.findBySlug(orgB.slug)).not.toBeNull();
      await expect(repos.organizations.findById(ctxA, orgB.id)).rejects.toThrow();
    });

    it('returns no membership for a user who does not belong to the organization', async () => {
      expect(await repos.memberships.findByUserAndOrganization('user_a', orgB.id)).toBeNull();
    });

    it('does not leak other tenants through the organization switcher', async () => {
      const memberships = await repos.memberships.listByUser('user_a');

      expect(memberships).toHaveLength(1);
      expect(memberships[0]?.organizationId).toBe(orgA.id);
    });
  });

  describe('repository isolation from caller mutation', () => {
    it('does not hand out references into its own storage', async () => {
      const loaded = await repos.memberships.findById(ctxB, membershipB.id);
      expect(loaded).not.toBeNull();

      (loaded as { role: string }).role = 'OWNER';

      const reloaded = await repos.memberships.findById(ctxB, membershipB.id);
      expect(reloaded?.role).toBe('DEVELOPER');
    });
  });

  describe('duplicate protection', () => {
    it('rejects a second membership for the same user and organization', async () => {
      await expect(
        repos.memberships.create(
          createMembership({
            id: 'mem_dupe',
            organizationId: orgB.id,
            userId: 'user_b_dev',
            role: 'MANAGER',
            now: NOW,
          }),
        ),
      ).rejects.toThrowError(/already a member/);
    });

    it('rejects a duplicate organization slug', async () => {
      const duplicate = createOrganization({
        id: 'org_c',
        name: 'Beta Corp',
        createdByUserId: 'user_c',
        now: NOW,
      });

      await expect(
        repos.organizations.createWithOwner(
          duplicate,
          createOwnerMembership({
            id: 'mem_c',
            organizationId: duplicate.id,
            userId: 'user_c',
            now: NOW,
          }),
        ),
      ).rejects.toThrowError(/slug/);
    });

    it('leaves no organization behind when the owner membership conflicts', async () => {
      const organization = createOrganization({
        id: 'org_d',
        name: 'Delta Works',
        createdByUserId: 'user_b_dev',
        now: NOW,
      });

      // Reuse an existing membership id so the membership write fails. The
      // organization must not survive a failed owner write.
      await expect(
        repos.organizations.createWithOwner(organization, {
          ...membershipB,
          organizationId: organization.id,
        }),
      ).rejects.toThrow();

      expect(await repos.organizations.findBySlug('delta-works')).toBeNull();
    });

    it('rejects a duplicate user id', async () => {
      const user = createUser({
        id: 'user_a',
        authUid: 'firebase_a',
        email: 'a@alpha.example',
        now: NOW,
      });

      await repos.users.create(user);
      await expect(repos.users.create(user)).rejects.toThrowError(/already exists/);
    });
  });
});
