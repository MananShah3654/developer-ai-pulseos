import type { GitHubRepositories } from '@pulseos/database';
import {
  addExternalLink,
  createPullRequestSnapshot,
  type GitHubEventResult,
  type GitHubRepository,
  recordGitHubEvent,
  refreshPullRequestSnapshot,
  type TenantContext,
} from '@pulseos/domain';
import {
  createDomainEvent,
  type DomainEvent,
  type DomainEventType,
  type EventPublisher,
} from '@pulseos/events';
import { extractJiraKeys } from '@pulseos/integrations-github';
import { AppError } from '@pulseos/shared';

import type { Clock, IdGenerator } from '../ports';
import type { WorkServiceDeps } from './work-service';
import { listWorkItems } from './work-service';

/**
 * Jira ↔ GitHub correlation (§29, §50) — where a verified webhook delivery
 * actually gets acted on.
 *
 * No `authorize()` call here, deliberately: there is no signed-in user, only
 * a webhook whose signature the caller already verified
 * (`verifyGitHubWebhookSignature`) before this function is ever reached —
 * the same trust boundary an `authorize()` call protects elsewhere, just
 * proven a different way. `ctx.userId: 'system:github-webhook'` marks every
 * write this produces as system-initiated in the audit trail, never
 * attributable to a person who didn't act.
 *
 * Idempotency (§50) is structural: `GitHubEvent.deliveryId` is looked up
 * *before* any correlation logic runs, and a hit short-circuits to the
 * cached result — a webhook redelivery can retry as many times as GitHub
 * wants without ever creating a duplicate `ExternalLink`.
 */

export interface GitHubCorrelationServiceDeps {
  readonly work: WorkServiceDeps;
  readonly github: GitHubRepositories;
  readonly events: EventPublisher;
  readonly clock: Clock;
  readonly ids: IdGenerator;
}

interface PullRequestWebhookPayload {
  readonly action: string;
  readonly number: number;
  readonly pull_request: {
    readonly number: number;
    readonly title: string;
    readonly body: string | null;
    readonly html_url: string;
    readonly merged: boolean;
    readonly head: { readonly ref: string };
  };
  readonly repository: { readonly full_name: string };
}

interface PushWebhookPayload {
  readonly ref: string;
  readonly commits: readonly { readonly message: string }[];
  readonly repository: { readonly full_name: string };
}

export interface ProcessGitHubWebhookInput {
  readonly deliveryId: string;
  readonly eventType: string;
  readonly repositoryFullName: string;
  readonly payload: unknown;
}

export interface ProcessGitHubWebhookResult {
  readonly organizationId: string;
  readonly result: GitHubEventResult;
  readonly linkedWorkItemIds: readonly string[];
  /** True only when this call actually ran the correlation logic — false on an idempotent replay. */
  readonly firstDelivery: boolean;
}

function prEventType(payload: PullRequestWebhookPayload): DomainEventType {
  if (payload.pull_request.merged) return 'github.pr.merged';
  return payload.action === 'opened' ? 'github.pr.opened' : 'github.pr.updated';
}

/**
 * Links every internal `WorkItem` whose Jira `ExternalLink` matches one of
 * the given keys to this PR. Scans the organization's work items in memory
 * rather than querying by external-link contents — fine at demo scale;
 * revisit if an organization's work-item count ever makes this slow.
 */
async function linkWorkItemsToPullRequest(
  deps: GitHubCorrelationServiceDeps,
  ctx: TenantContext,
  jiraKeys: readonly string[],
  pr: { number: number; url: string },
  now: Date,
): Promise<readonly string[]> {
  if (jiraKeys.length === 0) return [];

  const items = await listWorkItems(deps.work, ctx);
  const linked: string[] = [];

  for (const item of items) {
    const matchesKey = item.externalLinks.some(
      (link) => link.type === 'JIRA_ISSUE' && jiraKeys.includes(link.externalId),
    );
    if (!matchesKey) continue;

    const withPrLink = addExternalLink(
      item,
      { type: 'GITHUB_PULL_REQUEST', externalId: String(pr.number), url: pr.url },
      now,
    );

    if (withPrLink !== item) {
      await deps.work.work.workItems.update(ctx, withPrLink);
      linked.push(item.id);
    }
  }

  return linked;
}

async function handlePullRequestEvent(
  deps: GitHubCorrelationServiceDeps,
  ctx: TenantContext,
  repositoryId: string,
  payload: PullRequestWebhookPayload,
  now: Date,
): Promise<{
  result: GitHubEventResult;
  detail: string;
  linkedWorkItemIds: readonly string[];
  event: DomainEvent;
}> {
  const pr = payload.pull_request;
  const jiraKeys = extractJiraKeys(pr.head.ref, pr.title, pr.body);

  const existingSnapshot = await deps.github.pullRequestSnapshots.findByRepositoryAndNumber(
    ctx,
    repositoryId,
    pr.number,
  );
  const state = pr.merged ? 'MERGED' : payload.action === 'closed' ? 'CLOSED' : 'OPEN';

  if (existingSnapshot === null) {
    await deps.github.pullRequestSnapshots.create(
      ctx,
      createPullRequestSnapshot({
        id: deps.ids.next('pr'),
        organizationId: ctx.organizationId,
        repositoryId,
        number: pr.number,
        title: pr.title,
        url: pr.html_url,
        state,
        headBranch: pr.head.ref,
        authorLogin: 'unknown',
        now,
      }),
    );
  } else {
    await deps.github.pullRequestSnapshots.update(
      ctx,
      refreshPullRequestSnapshot(existingSnapshot, { title: pr.title, state }, now),
    );
  }

  const linkedWorkItemIds = await linkWorkItemsToPullRequest(
    deps,
    ctx,
    jiraKeys,
    { number: pr.number, url: pr.html_url },
    now,
  );

  const event = createDomainEvent({
    id: deps.ids.next('evt'),
    type: prEventType(payload),
    organizationId: ctx.organizationId,
    entityId: String(pr.number),
    correlationId: deps.ids.next('corr'),
    payload: { prNumber: pr.number, jiraKeys, linkedWorkItemIds },
    now,
  });

  return {
    result: 'PROCESSED',
    detail:
      jiraKeys.length === 0
        ? 'No Jira key found in branch/title/body.'
        : `Found ${jiraKeys.length} Jira key(s) (${jiraKeys.join(', ')}), linked ${linkedWorkItemIds.length} work item(s).`,
    linkedWorkItemIds,
    event,
  };
}

async function handlePushEvent(
  deps: GitHubCorrelationServiceDeps,
  ctx: TenantContext,
  payload: PushWebhookPayload,
  now: Date,
): Promise<{ result: GitHubEventResult; detail: string; linkedWorkItemIds: readonly string[] }> {
  const jiraKeys = extractJiraKeys(payload.ref, ...payload.commits.map((commit) => commit.message));

  if (jiraKeys.length === 0) {
    return { result: 'IGNORED', detail: 'No Jira key found in the push.', linkedWorkItemIds: [] };
  }

  const items = await listWorkItems(deps.work, ctx);
  const linked: string[] = [];

  for (const item of items) {
    const matchesKey = item.externalLinks.some(
      (link) => link.type === 'JIRA_ISSUE' && jiraKeys.includes(link.externalId),
    );
    if (!matchesKey) continue;

    const withCommitLink = addExternalLink(
      item,
      { type: 'GITHUB_COMMIT', externalId: payload.ref, url: null },
      now,
    );

    if (withCommitLink !== item) {
      await deps.work.work.workItems.update(ctx, withCommitLink);
      linked.push(item.id);
    }
  }

  return {
    result: 'PROCESSED',
    detail: `Found ${jiraKeys.length} Jira key(s) in push, linked ${linked.length} work item(s).`,
    linkedWorkItemIds: linked,
  };
}

export async function processGitHubWebhookEvent(
  deps: GitHubCorrelationServiceDeps,
  repository: GitHubRepository,
  input: ProcessGitHubWebhookInput,
): Promise<ProcessGitHubWebhookResult> {
  const organizationId = repository.organizationId;

  const ctx: TenantContext = {
    userId: 'system:github-webhook',
    organizationId,
    membershipId: 'system',
    roles: ['OWNER'],
  };

  const existing = await deps.github.events.findByDeliveryId(ctx, input.deliveryId);
  if (existing !== null) {
    return {
      organizationId,
      result: existing.result,
      linkedWorkItemIds: [],
      firstDelivery: false,
    };
  }

  const now = deps.clock.now();
  let result: GitHubEventResult = 'IGNORED';
  let detail: string | null = null;
  let linkedWorkItemIds: readonly string[] = [];

  try {
    if (input.eventType === 'pull_request') {
      const outcome = await handlePullRequestEvent(
        deps,
        ctx,
        repository.id,
        input.payload as PullRequestWebhookPayload,
        now,
      );
      result = outcome.result;
      detail = outcome.detail;
      linkedWorkItemIds = outcome.linkedWorkItemIds;
      await deps.events.publish(outcome.event);
    } else if (input.eventType === 'push') {
      const outcome = await handlePushEvent(deps, ctx, input.payload as PushWebhookPayload, now);
      result = outcome.result;
      detail = outcome.detail;
      linkedWorkItemIds = outcome.linkedWorkItemIds;
    } else {
      detail = `No correlation logic for event type "${input.eventType}".`;
    }
  } catch (error) {
    result = 'FAILED';
    detail = AppError.from(error).message;
  }

  await deps.github.events.create(
    ctx,
    recordGitHubEvent({
      id: deps.ids.next('ghevt'),
      organizationId,
      deliveryId: input.deliveryId,
      eventType: input.eventType,
      repositoryFullName: input.repositoryFullName,
      result,
      detail,
      now,
    }),
  );

  return { organizationId, result, linkedWorkItemIds, firstDelivery: true };
}
