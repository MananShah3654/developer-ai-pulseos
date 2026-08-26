import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import {
  createInvitation,
  createMembership,
  createOrganization,
  createOwnerMembership,
  createUser,
  type TenantContext,
} from '@pulseos/domain';

import { createFirestoreRepositories } from '../firestore/firestore-repositories';
import { getFirestoreDb, isEmulated } from '../firestore/firestore-client';
import type { Repositories } from '../repositories/ports';

/**
 * Firestore integration tests (§58).
 *
 * These run ONLY against the local emulator, and skip themselves when it is
 * not configured, so `npm test` stays green on a machine without it. CI runs
 * them through `npm run test:integration`, which starts the emulator first.
 *
 * Skipping is loud rather than silent: an unset FIRESTORE_EMULATOR_HOST means
 * the Firestore layer was NOT verified by this run.
 */
const emulatorAvailable = isEmulated();

if (!emulatorAvailable) {
  console.warn(
    '[skip] Firestore integration tests: FIRESTORE_EMULATOR_HOST is not set. Run `npm run test:integration`.',
  );
}

const NOW = new Date('2026-01-01T00:00:00.000Z');

async function clearEmulator(): Promise<void> {
  const host = process.env.FIRESTORE_EMULATOR_HOST;
  const projectId = process.env.GOOGLE_CLOUD_PROJECT ?? 'pulseos-local';

  const response = await fetch(
    `http://${host}/emulator/v1/projects/${projectId}/databases/(default)/documents`,
    { method: 'DELETE' },
  );

  if (!response.ok) {
    throw new Error(`Failed to clear the Firestore emulator: ${response.status}`);
  }
}

describe.skipIf(!emulatorAvailable)('Firestore repositories (emulator)', () => {
  let repos: Repositories;
  let ctxA: TenantContext;
  let ctxB: TenantContext;

  const orgA = createOrganization({
    id: 'org_a',
    name: 'Alpha Industries',
    createdByUserId: 'user_a',
    now: NOW,
  });
  const orgB = createOrganization({
    id: 'org_b',
    name: 'Beta Corp',
    createdByUserId: 'user_b',
    now: NOW,
  });

  beforeEach(async () => {
    await clearEmulator();
    repos = createFirestoreRepositories(getFirestoreDb());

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

    ctxA = { userId: 'user_a', organizationId: orgA.id, membershipId: ownerA.id, roles: ['OWNER'] };
    ctxB = { userId: 'user_b', organizationId: orgB.id, membershipId: ownerB.id, roles: ['OWNER'] };
  });

  afterAll(async () => {
    if (emulatorAvailable) await clearEmulator();
  });

  describe('createWithOwner', () => {
    it('writes the organization and its owner membership together', async () => {
      const organization = await repos.organizations.findById(ctxA, orgA.id);
      const membership = await repos.memberships.findByUserAndOrganization('user_a', orgA.id);

      expect(organization?.slug).toBe('alpha-industries');
      expect(membership?.role).toBe('OWNER');
      expect(membership?.status).toBe('ACTIVE');
    });

    it('rejects a duplicate slug and writes nothing', async () => {
      const duplicate = createOrganization({
        id: 'org_dupe',
        name: 'Alpha Industries',
        createdByUserId: 'user_c',
        now: NOW,
      });

      await expect(
        repos.organizations.createWithOwner(
          duplicate,
          createOwnerMembership({
            id: 'mem_dupe',
            organizationId: duplicate.id,
            userId: 'user_c',
            now: NOW,
          }),
        ),
      ).rejects.toThrowError(/slug/);

      expect(await repos.memberships.listByUser('user_c')).toHaveLength(0);
    });
  });

  describe('tenant isolation', () => {
    it('refuses to load another tenant organization by id', async () => {
      await expect(repos.organizations.findById(ctxA, orgB.id)).rejects.toThrowError(
        /Cross-tenant organization/,
      );
    });

    it('refuses to load another tenant membership by id', async () => {
      await expect(repos.memberships.findById(ctxA, 'mem_b')).rejects.toThrowError(
        /Cross-tenant membership/,
      );
    });

    it('lists only the context tenant members', async () => {
      await repos.memberships.create(
        createMembership({
          id: 'mem_b_dev',
          organizationId: orgB.id,
          userId: 'user_b_dev',
          role: 'DEVELOPER',
          now: NOW,
        }),
      );

      expect(await repos.memberships.listByOrganization(ctxA)).toHaveLength(1);
      expect(await repos.memberships.listByOrganization(ctxB)).toHaveLength(2);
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

      expect(await repos.invitations.listByOrganization(ctxB)).toHaveLength(0);
    });
  });

  describe('round-tripping', () => {
    it('preserves dates through Firestore timestamps', async () => {
      const invitation = createInvitation({
        id: 'inv_a',
        organizationId: orgA.id,
        email: 'invitee@alpha.example',
        role: 'QA',
        tokenHash: 'hash_a',
        invitedByUserId: 'user_a',
        now: NOW,
      });

      await repos.invitations.create(ctxA, invitation);
      const loaded = await repos.invitations.findById(ctxA, invitation.id);

      expect(loaded?.createdAt).toBeInstanceOf(Date);
      expect(loaded?.createdAt.toISOString()).toBe(NOW.toISOString());
      expect(loaded?.expiresAt.toISOString()).toBe(invitation.expiresAt.toISOString());
      expect(loaded?.acceptedAt).toBeNull();
      expect(loaded?.acceptedByUserId).toBeNull();
    });

    it('preserves a null photo url on a user', async () => {
      const user = createUser({
        id: 'user_a',
        authUid: 'firebase_a',
        email: 'a@alpha.example',
        now: NOW,
      });

      await repos.users.create(user);
      const loaded = await repos.users.findByAuthUid('firebase_a');

      expect(loaded?.photoUrl).toBeNull();
      expect(loaded?.displayName).toBe('a');
      expect(loaded?.email).toBe('a@alpha.example');
    });
  });

  describe('duplicate protection', () => {
    it('rejects a second membership for the same user and organization', async () => {
      await expect(
        repos.memberships.create(
          createMembership({
            id: 'mem_a_again',
            organizationId: orgA.id,
            userId: 'user_a',
            role: 'MANAGER',
            now: NOW,
          }),
        ),
      ).rejects.toThrowError(/already a member/);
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
