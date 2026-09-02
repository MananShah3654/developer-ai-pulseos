import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as AuthModule from '@pulseos/auth';

/**
 * MILESTONE 2 REQUIRED TEST.
 *
 * "A Developer-role user cannot see another org's seeded project."
 *
 * Driven through the real route handlers, so it covers the whole path a
 * request actually takes rather than the services alone.
 */

const identitiesByCookie: Record<string, { authUid: string; email: string }> = {
  session_owner_a: { authUid: 'firebase_a', email: 'owner@alpha.example' },
  session_dev_b: { authUid: 'firebase_dev_b', email: 'dev@beta.example' },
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

const { createInMemoryRepositories, createInMemoryWorkRepositories, InMemoryRateLimiter } =
  await import('@pulseos/database');
const {
  createOrganizationForUser,
  ensureUserForIdentity,
  fixedClock,
  seedDemoData,
  sequentialIdGenerator,
} = await import('@pulseos/application');

let testDeps: ReturnType<typeof buildDeps>;

function buildDeps() {
  return {
    repos: createInMemoryRepositories(),
    work: createInMemoryWorkRepositories(),
    clock: fixedClock(new Date('2026-01-01T00:00:00.000Z')),
    ids: sequentialIdGenerator(),
    rateLimiter: new InMemoryRateLimiter(),
  };
}

vi.mock('@/server/deps', () => ({
  getServiceDeps: () => testDeps,
}));

const projectsRoute = await import('../org/[slug]/projects/route');
const workItemsRoute = await import('../org/[slug]/work-items/route');
const workItemRoute = await import('../org/[slug]/work-items/[workItemId]/route');

function params<T extends Record<string, string>>(value: T) {
  return { params: Promise.resolve(value) };
}

function get(url = 'http://localhost/api') {
  return new Request(url);
}

function patch(body: unknown) {
  return new Request('http://localhost/api', {
    method: 'PATCH',
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json' },
  });
}

describe('work-system tenant isolation', () => {
  let orgASlug: string;
  let orgBSlug: string;
  let seededWorkItemId: string;

  beforeEach(async () => {
    testDeps = buildDeps();
    currentCookie = undefined;

    const identity = (authUid: string, email: string) => ({
      authUid,
      email,
      emailVerified: true,
      displayName: null,
      photoUrl: null,
    });

    const ownerA = await ensureUserForIdentity(
      testDeps,
      identity('firebase_a', 'owner@alpha.example'),
    );
    const createdA = await createOrganizationForUser(testDeps, ownerA, {
      name: 'Alpha Industries',
    });
    orgASlug = createdA.organization.slug;

    // Alpha seeds the demo project — this is the data org B must not see.
    const seeded = await seedDemoData(testDeps, {
      userId: ownerA.id,
      organizationId: createdA.organization.id,
      membershipId: createdA.ownerMembership.id,
      roles: ['OWNER'],
    });
    seededWorkItemId = seeded.workItemIds[0]!;

    // Beta exists separately, with a DEVELOPER as its only member.
    const devB = await ensureUserForIdentity(
      testDeps,
      identity('firebase_dev_b', 'dev@beta.example'),
    );
    const createdB = await createOrganizationForUser(testDeps, devB, { name: 'Beta Corp' });
    orgBSlug = createdB.organization.slug;

    await testDeps.repos.memberships.update(
      {
        userId: devB.id,
        organizationId: createdB.organization.id,
        membershipId: createdB.ownerMembership.id,
        roles: ['OWNER'],
      },
      { ...createdB.ownerMembership, role: 'DEVELOPER' },
    );
  });

  it('a developer in org B cannot list org A projects', async () => {
    currentCookie = 'session_dev_b';

    const response = await projectsRoute.GET(get(), params({ slug: orgASlug }));

    expect(response.status).toBe(403);
    expect(JSON.stringify(await response.json())).not.toContain('Payment Platform');
  });

  it('a developer in org B sees no projects in their own organization', async () => {
    currentCookie = 'session_dev_b';

    const response = await projectsRoute.GET(get(), params({ slug: orgBSlug }));
    const body = (await response.json()) as { projects: unknown[] };

    expect(response.status).toBe(200);
    expect(body.projects).toEqual([]);
  });

  it('a developer in org B cannot list org A work items', async () => {
    currentCookie = 'session_dev_b';

    const response = await workItemsRoute.GET(get(), params({ slug: orgASlug }));

    expect(response.status).toBe(403);
  });

  it('a developer in org B cannot move an org A work item', async () => {
    currentCookie = 'session_dev_b';

    const response = await workItemRoute.PATCH(
      patch({ status: 'TODO' }),
      params({ slug: orgASlug, workItemId: seededWorkItemId }),
    );

    expect(response.status).toBe(403);

    // And org A is unchanged.
    currentCookie = 'session_owner_a';
    const item = await workItemRoute.GET(
      get(),
      params({ slug: orgASlug, workItemId: seededWorkItemId }),
    );

    expect(((await item.json()) as { status: string }).status).toBe('IN_PROGRESS');
  });

  it('a developer in org B cannot create work in org A', async () => {
    currentCookie = 'session_dev_b';

    const response = await workItemsRoute.POST(
      new Request('http://localhost/api', {
        method: 'POST',
        body: JSON.stringify({ projectId: 'proj_1', title: 'Injected work' }),
        headers: { 'content-type': 'application/json' },
      }),
      params({ slug: orgASlug }),
    );

    expect(response.status).toBe(403);
  });

  it('the owner of org A does see the seeded project', async () => {
    currentCookie = 'session_owner_a';

    const response = await projectsRoute.GET(get(), params({ slug: orgASlug }));
    const body = (await response.json()) as { projects: { name: string }[] };

    expect(response.status).toBe(200);
    expect(body.projects[0]?.name).toBe('Payment Platform');
  });

  it('labels seeded work as demo data so it cannot be mistaken for real work', async () => {
    currentCookie = 'session_owner_a';

    const response = await workItemsRoute.GET(get(), params({ slug: orgASlug }));
    const body = (await response.json()) as { workItems: { title: string }[] };

    expect(body.workItems.length).toBeGreaterThan(0);
    expect(body.workItems.every((item) => item.title.startsWith('[demo]'))).toBe(true);
  });

  describe('server-side transition enforcement through the API', () => {
    it('rejects an illegal transition even though the client asked for it', async () => {
      currentCookie = 'session_owner_a';

      const response = await workItemRoute.PATCH(
        patch({ status: 'DONE' }),
        params({ slug: orgASlug, workItemId: seededWorkItemId }),
      );

      expect(response.status).toBe(409);
      expect(((await response.json()) as { error: { code: string } }).error.code).toBe(
        'work_item.invalid_transition',
      );
    });

    it('accepts a legal transition', async () => {
      currentCookie = 'session_owner_a';

      const response = await workItemRoute.PATCH(
        patch({ status: 'IN_REVIEW' }),
        params({ slug: orgASlug, workItemId: seededWorkItemId }),
      );

      expect(response.status).toBe(200);
      expect(((await response.json()) as { status: string }).status).toBe('IN_REVIEW');
    });

    it('refuses to change more than one field at a time', async () => {
      currentCookie = 'session_owner_a';

      const response = await workItemRoute.PATCH(
        patch({ status: 'IN_REVIEW', priority: 'LOW' }),
        params({ slug: orgASlug, workItemId: seededWorkItemId }),
      );

      expect(response.status).toBe(400);
    });
  });
});
