import { beforeEach, describe, expect, it } from 'vitest';

import { InProcessEventPublisher } from '@pulseos/events';
import {
  addExternalLink,
  connectGitHubRepository,
  type Role,
  type TenantContext,
} from '@pulseos/domain';
import {
  createInMemoryGitHubRepositories,
  createInMemoryWorkRepositories,
} from '@pulseos/database';

import { fixedClock, sequentialIdGenerator } from '../ports';
import { createProjectForContext, createWorkItemForContext } from '../services/work-service';
import {
  type GitHubCorrelationServiceDeps,
  processGitHubWebhookEvent,
} from '../services/github-correlation-service';

const NOW = new Date('2026-01-01T00:00:00.000Z');

function ctxFor(roles: Role[], organizationId = 'org_a', userId = 'user_a'): TenantContext {
  return { userId, organizationId, membershipId: `mem_${userId}`, roles };
}

describe('processGitHubWebhookEvent (Milestone 7)', () => {
  let deps: GitHubCorrelationServiceDeps;
  let ownerCtx: TenantContext;
  let projectId: string;

  beforeEach(async () => {
    deps = {
      work: {
        work: createInMemoryWorkRepositories(),
        clock: fixedClock(NOW),
        ids: sequentialIdGenerator(),
      },
      github: createInMemoryGitHubRepositories(),
      events: new InProcessEventPublisher(),
      clock: fixedClock(NOW),
      ids: sequentialIdGenerator(),
    };

    ownerCtx = ctxFor(['OWNER']);

    const project = await createProjectForContext(deps.work, ownerCtx, {
      name: 'Payment Platform',
    });
    projectId = project.id;

    await deps.github.repositories.create(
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

  function pullRequestPayload(
    overrides: Partial<{
      title: string;
      body: string | null;
      headRef: string;
      merged: boolean;
      action: string;
    }> = {},
  ) {
    return {
      action: overrides.action ?? 'opened',
      number: 482,
      pull_request: {
        number: 482,
        title: overrides.title ?? 'Add refund endpoint',
        body: overrides.body ?? null,
        html_url: 'https://github.com/acme/payment-platform/pull/482',
        merged: overrides.merged ?? false,
        head: { ref: overrides.headRef ?? 'feature/JHAX-482-refund' },
      },
      repository: { full_name: 'acme/payment-platform' },
    };
  }

  async function repository() {
    const repo = await deps.github.repositories.findByFullName('acme/payment-platform');
    if (repo === null) throw new Error('fixture repository missing');
    return repo;
  }

  it('links a WorkItem whose Jira external link matches the PR branch key', async () => {
    const workItem = await createWorkItemForContext(deps.work, ownerCtx, {
      projectId,
      type: 'BUG',
      title: 'Card payments fail for amounts over 10,000',
    });
    await deps.work.work.workItems.update(
      ownerCtx,
      addExternalLink(workItem, { type: 'JIRA_ISSUE', externalId: 'JHAX-482', url: null }, NOW),
    );

    const result = await processGitHubWebhookEvent(deps, await repository(), {
      deliveryId: 'delivery_1',
      eventType: 'pull_request',
      repositoryFullName: 'acme/payment-platform',
      payload: pullRequestPayload(),
    });

    expect(result.result).toBe('PROCESSED');
    expect(result.linkedWorkItemIds).toEqual([workItem.id]);

    const updated = await deps.work.work.workItems.findById(ownerCtx, workItem.id);
    expect(updated?.externalLinks).toContainEqual(
      expect.objectContaining({ type: 'GITHUB_PULL_REQUEST', externalId: '482' }),
    );
  });

  it('does nothing destructive when no WorkItem matches the key — still records the event', async () => {
    const result = await processGitHubWebhookEvent(deps, await repository(), {
      deliveryId: 'delivery_2',
      eventType: 'pull_request',
      repositoryFullName: 'acme/payment-platform',
      payload: pullRequestPayload(),
    });

    expect(result.result).toBe('PROCESSED');
    expect(result.linkedWorkItemIds).toEqual([]);
  });

  it('is a no-op on redelivery of the same event (§50)', async () => {
    const workItem = await createWorkItemForContext(deps.work, ownerCtx, {
      projectId,
      type: 'BUG',
      title: 'Card payments fail for amounts over 10,000',
    });
    await deps.work.work.workItems.update(
      ownerCtx,
      addExternalLink(workItem, { type: 'JIRA_ISSUE', externalId: 'JHAX-482', url: null }, NOW),
    );

    const input = {
      deliveryId: 'delivery_3',
      eventType: 'pull_request',
      repositoryFullName: 'acme/payment-platform',
      payload: pullRequestPayload(),
    };

    const first = await processGitHubWebhookEvent(deps, await repository(), input);
    expect(first.firstDelivery).toBe(true);
    expect(first.linkedWorkItemIds).toEqual([workItem.id]);

    const second = await processGitHubWebhookEvent(deps, await repository(), input);
    expect(second.firstDelivery).toBe(false);

    const updated = await deps.work.work.workItems.findById(ownerCtx, workItem.id);
    const prLinks =
      updated?.externalLinks.filter((link) => link.type === 'GITHUB_PULL_REQUEST') ?? [];
    expect(prLinks).toHaveLength(1);
  });

  it('correlates via a Jira key in a push event commit message', async () => {
    const workItem = await createWorkItemForContext(deps.work, ownerCtx, {
      projectId,
      type: 'TASK',
      title: 'Migrate settlement job',
    });
    await deps.work.work.workItems.update(
      ownerCtx,
      addExternalLink(workItem, { type: 'JIRA_ISSUE', externalId: 'JHAX-500', url: null }, NOW),
    );

    const result = await processGitHubWebhookEvent(deps, await repository(), {
      deliveryId: 'delivery_push_1',
      eventType: 'push',
      repositoryFullName: 'acme/payment-platform',
      payload: {
        ref: 'refs/heads/main',
        commits: [{ message: 'JHAX-500 Migrate settlement job to new ledger' }],
        repository: { full_name: 'acme/payment-platform' },
      },
    });

    expect(result.result).toBe('PROCESSED');
    expect(result.linkedWorkItemIds).toEqual([workItem.id]);
  });
});
