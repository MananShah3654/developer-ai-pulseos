import { createHmac } from 'node:crypto';

import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * MILESTONE 7 REQUIRED TEST.
 *
 * "Opening a PR with a Jira key in its title against a connected repo
 * correctly creates an ExternalLink... without duplicate links on webhook
 * redelivery." Driven through the real route handler with a properly HMAC
 * -signed payload, so it covers signature verification and the raw-body
 * handling that matters for it — not just the correlation service alone
 * (already covered separately in `github-correlation.test.ts`).
 */

const SECRET = 'test-webhook-secret';
process.env['GITHUB_WEBHOOK_SECRET'] = SECRET;

const { createInMemoryGitHubRepositories, createInMemoryWorkRepositories, InMemoryRateLimiter } =
  await import('@pulseos/database');
const { addExternalLink, connectGitHubRepository } = await import('@pulseos/domain');
const { createProjectForContext, createWorkItemForContext, fixedClock, sequentialIdGenerator } =
  await import('@pulseos/application');
const { InProcessEventPublisher } = await import('@pulseos/events');

const NOW = new Date('2026-01-01T00:00:00.000Z');
const ownerCtx = {
  userId: 'user_a',
  organizationId: 'org_a',
  membershipId: 'mem_a',
  roles: ['OWNER'] as const,
};

let testDeps: ReturnType<typeof buildDeps>;

function buildDeps() {
  return {
    work: createInMemoryWorkRepositories(),
    github: createInMemoryGitHubRepositories(),
    events: new InProcessEventPublisher(),
    clock: fixedClock(NOW),
    ids: sequentialIdGenerator(),
    rateLimiter: new InMemoryRateLimiter(),
  };
}

vi.mock('@/server/deps', () => ({
  getServiceDeps: () => testDeps,
}));

const webhookRoute = await import('../webhooks/github/route');

function signedRequest(body: string, secret = SECRET): Request {
  const signature = `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`;

  return new Request('http://localhost/api/webhooks/github', {
    method: 'POST',
    body,
    headers: {
      'content-type': 'application/json',
      'x-hub-signature-256': signature,
      'x-github-delivery': 'delivery_route_1',
      'x-github-event': 'pull_request',
    },
  });
}

describe('POST /api/webhooks/github', () => {
  let workItemId: string;

  beforeEach(async () => {
    testDeps = buildDeps();

    const deps = { work: testDeps.work, clock: testDeps.clock, ids: testDeps.ids };
    const project = await createProjectForContext(deps, ownerCtx, { name: 'Payment Platform' });
    const workItem = await createWorkItemForContext(deps, ownerCtx, {
      projectId: project.id,
      type: 'BUG',
      title: 'Card payments fail for amounts over 10,000',
    });
    workItemId = workItem.id;

    await testDeps.work.workItems.update(
      ownerCtx,
      addExternalLink(workItem, { type: 'JIRA_ISSUE', externalId: 'JHAX-482', url: null }, NOW),
    );

    await testDeps.github.repositories.create(
      ownerCtx,
      connectGitHubRepository({
        id: 'ghrepo_1',
        organizationId: ownerCtx.organizationId,
        integrationAccountId: 'integ_1',
        owner: 'acme',
        name: 'payment-platform',
        defaultBranch: 'main',
        url: 'https://github.com/acme/payment-platform',
        now: NOW,
      }),
    );
  });

  const payload = JSON.stringify({
    action: 'opened',
    number: 482,
    pull_request: {
      number: 482,
      title: 'Add refund endpoint',
      body: null,
      html_url: 'https://github.com/acme/payment-platform/pull/482',
      merged: false,
      head: { ref: 'feature/JHAX-482-refund' },
    },
    repository: { full_name: 'acme/payment-platform' },
  });

  it('rejects a payload with an invalid signature', async () => {
    const response = await webhookRoute.POST(signedRequest(payload, 'wrong-secret'));

    expect(response.status).toBe(403);

    const workItem = await testDeps.work.workItems.findById(ownerCtx, workItemId);
    expect(
      workItem?.externalLinks.filter((link) => link.type === 'GITHUB_PULL_REQUEST'),
    ).toHaveLength(0);
  });

  it('accepts a correctly signed PR-opened payload and links the matching WorkItem', async () => {
    const response = await webhookRoute.POST(signedRequest(payload));

    expect(response.status).toBe(200);
    const body = (await response.json()) as { result: string; linkedWorkItemIds: string[] };
    expect(body.result).toBe('PROCESSED');
    expect(body.linkedWorkItemIds).toEqual([workItemId]);

    const workItem = await testDeps.work.workItems.findById(ownerCtx, workItemId);
    expect(workItem?.externalLinks).toContainEqual(
      expect.objectContaining({ type: 'GITHUB_PULL_REQUEST', externalId: '482' }),
    );
  });

  it('redelivering the identical event is a no-op — no duplicate link', async () => {
    await webhookRoute.POST(signedRequest(payload));
    const second = await webhookRoute.POST(signedRequest(payload));

    expect(second.status).toBe(200);
    const body = (await second.json()) as { firstDelivery: boolean };
    expect(body.firstDelivery).toBe(false);

    const workItem = await testDeps.work.workItems.findById(ownerCtx, workItemId);
    const prLinks =
      workItem?.externalLinks.filter((link) => link.type === 'GITHUB_PULL_REQUEST') ?? [];
    expect(prLinks).toHaveLength(1);
  });
});
