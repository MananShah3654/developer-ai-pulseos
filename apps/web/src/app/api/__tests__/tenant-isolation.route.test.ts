import { beforeEach, describe, expect, it, vi } from 'vitest';

// Type-only, so it is erased before vi.mock hoisting matters.
import type * as AuthModule from '@pulseos/auth';

/**
 * MILESTONE 1 EXIT CRITERION.
 *
 * A user from organization A must not be able to read or write organization
 * B's data through any API path. This exercises the real stack — route
 * handler, session lookup, tenant context resolution, authorization,
 * services, repositories — with only Firebase's own token verification
 * stubbed, since that is Google's code and not what is under test.
 *
 * Every case here is written as an attack, not as a feature.
 */

const identitiesByCookie: Record<string, { authUid: string; email: string }> = {
  session_owner_a: { authUid: 'firebase_a', email: 'owner@alpha.example' },
  session_owner_b: { authUid: 'firebase_b', email: 'owner@beta.example' },
  session_outsider: { authUid: 'firebase_x', email: 'outsider@evil.example' },
};

let currentCookie: string | undefined;

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === 'pulseos_session' && currentCookie !== undefined
        ? { name, value: currentCookie }
        : undefined,
    set: vi.fn(),
    delete: vi.fn(),
  }),
}));

vi.mock('@pulseos/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof AuthModule>();

  return {
    ...actual,
    // Firebase verification is stubbed; everything else — authorize(),
    // resolveTenantContext(), the token hashing — remains the real thing.
    verifySessionCookie: async (cookie: string) => {
      const identity = identitiesByCookie[cookie];
      if (identity === undefined) throw new Error('invalid session cookie');

      return {
        authUid: identity.authUid,
        email: identity.email,
        emailVerified: true,
        displayName: null,
        photoUrl: null,
      };
    },
  };
});

const { createInMemoryRepositories, InMemoryRateLimiter } = await import('@pulseos/database');
const { fixedClock, sequentialIdGenerator } = await import('@pulseos/application');

let testDeps: Awaited<ReturnType<typeof buildDeps>>;

function buildDeps() {
  return {
    repos: createInMemoryRepositories(),
    clock: fixedClock(new Date('2026-01-01T00:00:00.000Z')),
    ids: sequentialIdGenerator(),
    rateLimiter: new InMemoryRateLimiter(),
  };
}

vi.mock('@/server/deps', () => ({
  getServiceDeps: () => testDeps,
}));

const { ensureUserForIdentity, createOrganizationForUser, inviteMember } =
  await import('@pulseos/application');
const membersRoute = await import('../org/[slug]/members/route');
const memberRoute = await import('../org/[slug]/members/[membershipId]/route');
const invitationsRoute = await import('../org/[slug]/invitations/route');
const organizationsRoute = await import('../organizations/route');

function asAuthUid(cookie: string | undefined): void {
  currentCookie = cookie;
}

function params<T extends Record<string, string>>(value: T) {
  return { params: Promise.resolve(value) };
}

function jsonRequest(body: unknown): Request {
  return new Request('http://localhost/api', {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json' },
  });
}

describe('cross-tenant access through the API', () => {
  let orgASlug: string;
  let orgBSlug: string;
  let ownerBMembershipId: string;

  beforeEach(async () => {
    testDeps = buildDeps();
    currentCookie = undefined;

    const ownerA = await ensureUserForIdentity(testDeps, {
      authUid: 'firebase_a',
      email: 'owner@alpha.example',
      emailVerified: true,
      displayName: null,
      photoUrl: null,
    });
    const ownerB = await ensureUserForIdentity(testDeps, {
      authUid: 'firebase_b',
      email: 'owner@beta.example',
      emailVerified: true,
      displayName: null,
      photoUrl: null,
    });

    const createdA = await createOrganizationForUser(testDeps, ownerA, {
      name: 'Alpha Industries',
    });
    const createdB = await createOrganizationForUser(testDeps, ownerB, { name: 'Beta Corp' });

    orgASlug = createdA.organization.slug;
    orgBSlug = createdB.organization.slug;
    ownerBMembershipId = createdB.ownerMembership.id;

    // Give org B an invitation, so "list invitations" has something to leak.
    await inviteMember(
      testDeps,
      {
        userId: ownerB.id,
        organizationId: createdB.organization.id,
        membershipId: createdB.ownerMembership.id,
        roles: ['OWNER'],
      },
      { email: 'newhire@beta.example', role: 'DEVELOPER' },
    );
  });

  describe('reading another tenant', () => {
    it('refuses to list org B members with an org A session', async () => {
      asAuthUid('session_owner_a');

      const response = await membersRoute.GET(
        new Request('http://localhost'),
        params({ slug: orgBSlug }),
      );

      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({
        error: {
          category: 'AUTHORIZATION_ERROR',
          code: 'organization.access_denied',
          message: 'You do not have access to this organization.',
        },
      });
    });

    it('refuses to list org B invitations with an org A session', async () => {
      asAuthUid('session_owner_a');

      const response = await invitationsRoute.GET(
        new Request('http://localhost'),
        params({ slug: orgBSlug }),
      );

      expect(response.status).toBe(403);
      expect(JSON.stringify(await response.json())).not.toContain('newhire@beta.example');
    });

    it('lists only its own members for a legitimate session', async () => {
      asAuthUid('session_owner_a');

      const response = await membersRoute.GET(
        new Request('http://localhost'),
        params({ slug: orgASlug }),
      );
      const body = (await response.json()) as { members: unknown[] };

      expect(response.status).toBe(200);
      expect(body.members).toHaveLength(1);
    });

    it('does not reveal other organizations through the switcher', async () => {
      asAuthUid('session_owner_a');

      const body = (await (await organizationsRoute.GET()).json()) as {
        organizations: { slug: string }[];
      };

      expect(body.organizations.map((organization) => organization.slug)).toEqual([orgASlug]);
    });
  });

  describe('writing to another tenant', () => {
    it('refuses to change a role in org B with an org A session', async () => {
      asAuthUid('session_owner_a');

      const response = await memberRoute.PATCH(
        jsonRequest({ role: 'CLIENT' }),
        params({ slug: orgBSlug, membershipId: ownerBMembershipId }),
      );

      expect(response.status).toBe(403);

      // And org B is untouched.
      asAuthUid('session_owner_b');
      const members = (await (
        await membersRoute.GET(new Request('http://localhost'), params({ slug: orgBSlug }))
      ).json()) as { members: { role: string }[] };

      expect(members.members[0]?.role).toBe('OWNER');
    });

    it('refuses to suspend a member of org B with an org A session', async () => {
      asAuthUid('session_owner_a');

      const response = await memberRoute.DELETE(
        new Request('http://localhost', { method: 'DELETE' }),
        params({ slug: orgBSlug, membershipId: ownerBMembershipId }),
      );

      expect(response.status).toBe(403);
    });

    it('refuses to invite into org B with an org A session', async () => {
      asAuthUid('session_owner_a');

      const response = await invitationsRoute.POST(
        jsonRequest({ email: 'attacker@evil.example', role: 'OWNER' }),
        params({ slug: orgBSlug }),
      );

      expect(response.status).toBe(403);

      asAuthUid('session_owner_b');
      const invitations = (await (
        await invitationsRoute.GET(new Request('http://localhost'), params({ slug: orgBSlug }))
      ).json()) as { invitations: { email: string }[] };

      expect(invitations.invitations.map((invitation) => invitation.email)).toEqual([
        'newhire@beta.example',
      ]);
    });
  });

  describe('tenant enumeration', () => {
    it('answers identically for a real organization and a nonexistent one', async () => {
      asAuthUid('session_outsider');

      const real = await membersRoute.GET(
        new Request('http://localhost'),
        params({ slug: orgBSlug }),
      );
      const fake = await membersRoute.GET(
        new Request('http://localhost'),
        params({ slug: 'no-such-organization' }),
      );

      // Status, code and message must all match: any difference is an oracle
      // for discovering which organizations exist.
      expect(real.status).toBe(fake.status);
      expect(await real.json()).toEqual(await fake.json());
    });
  });

  describe('unauthenticated access', () => {
    it('refuses every organization route without a session', async () => {
      asAuthUid(undefined);

      const responses = await Promise.all([
        membersRoute.GET(new Request('http://localhost'), params({ slug: orgASlug })),
        invitationsRoute.GET(new Request('http://localhost'), params({ slug: orgASlug })),
        invitationsRoute.POST(
          jsonRequest({ email: 'x@y.example', role: 'QA' }),
          params({ slug: orgASlug }),
        ),
        memberRoute.PATCH(
          jsonRequest({ role: 'QA' }),
          params({ slug: orgASlug, membershipId: 'mem_1' }),
        ),
      ]);

      for (const response of responses) {
        expect(response.status).toBe(401);
      }
    });

    it('refuses a forged session cookie', async () => {
      asAuthUid('session_forged_by_attacker');

      const response = await membersRoute.GET(
        new Request('http://localhost'),
        params({ slug: orgASlug }),
      );

      expect(response.status).toBe(401);
    });
  });

  describe('privilege escalation within a tenant', () => {
    it('refuses a developer session trying to invite', async () => {
      // Promote nobody: instead act as owner B, who legitimately holds a
      // session, against org B, but with a role that lacks members.manage.
      asAuthUid('session_owner_b');

      const ownerB = await testDeps.repos.users.findByAuthUid('firebase_b');
      const memberships = await testDeps.repos.memberships.listByUser(ownerB!.id);
      const membership = memberships[0]!;

      await testDeps.repos.memberships.update(
        {
          userId: ownerB!.id,
          organizationId: membership.organizationId,
          membershipId: membership.id,
          roles: ['OWNER'],
        },
        { ...membership, role: 'DEVELOPER' },
      );

      const response = await invitationsRoute.POST(
        jsonRequest({ email: 'someone@beta.example', role: 'OWNER' }),
        params({ slug: orgBSlug }),
      );

      expect(response.status).toBe(403);
      expect((await response.json()).error.code).toBe('authorization.permission_denied');
    });
  });
});
