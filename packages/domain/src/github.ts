/**
 * `GitHubRepository`, `GitHubEvent`, and `PullRequestSnapshot` (§10, §28,
 * §29, §50).
 *
 * `GitHubEvent.deliveryId` is GitHub's own `X-GitHub-Delivery` header — a
 * value GitHub itself guarantees is unique per delivery attempt and
 * identical across a redelivery of the *same* attempt. Recording it here
 * before doing anything else is what makes "redelivering the same webhook
 * event is a no-op" (Milestone 7's exit condition) a lookup instead of a
 * best-effort dedup heuristic.
 */

export interface GitHubRepository {
  readonly id: string;
  readonly organizationId: string;
  readonly integrationAccountId: string;
  readonly owner: string;
  readonly name: string;
  /** `owner/name` — how GitHub identifies a repo in webhook payloads. */
  readonly fullName: string;
  readonly defaultBranch: string;
  readonly url: string;
  readonly connectedAt: Date;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface ConnectGitHubRepositoryInput {
  id: string;
  organizationId: string;
  integrationAccountId: string;
  owner: string;
  name: string;
  defaultBranch: string;
  url: string;
  now: Date;
}

export function connectGitHubRepository({
  id,
  organizationId,
  integrationAccountId,
  owner,
  name,
  defaultBranch,
  url,
  now,
}: ConnectGitHubRepositoryInput): GitHubRepository {
  return {
    id,
    organizationId,
    integrationAccountId,
    owner,
    name,
    fullName: `${owner}/${name}`,
    defaultBranch,
    url,
    connectedAt: now,
    createdAt: now,
    updatedAt: now,
  };
}

export const GITHUB_EVENT_RESULTS = ['PROCESSED', 'IGNORED', 'FAILED'] as const;
export type GitHubEventResult = (typeof GITHUB_EVENT_RESULTS)[number];

export interface GitHubEvent {
  readonly id: string;
  readonly organizationId: string;
  readonly deliveryId: string;
  readonly eventType: string;
  readonly action: string | null;
  readonly repositoryFullName: string;
  readonly result: GitHubEventResult;
  readonly detail: string | null;
  readonly receivedAt: Date;
}

export interface RecordGitHubEventInput {
  id: string;
  organizationId: string;
  deliveryId: string;
  eventType: string;
  action?: string | null;
  repositoryFullName: string;
  result: GitHubEventResult;
  detail?: string | null;
  now: Date;
}

export function recordGitHubEvent({
  id,
  organizationId,
  deliveryId,
  eventType,
  action = null,
  repositoryFullName,
  result,
  detail = null,
  now,
}: RecordGitHubEventInput): GitHubEvent {
  return {
    id,
    organizationId,
    deliveryId,
    eventType,
    action,
    repositoryFullName,
    result,
    detail,
    receivedAt: now,
  };
}

export const PULL_REQUEST_STATES = ['OPEN', 'CLOSED', 'MERGED'] as const;
export type PullRequestState = (typeof PULL_REQUEST_STATES)[number];

export interface PullRequestSnapshot {
  readonly id: string;
  readonly organizationId: string;
  readonly repositoryId: string;
  readonly number: number;
  readonly title: string;
  readonly url: string;
  readonly state: PullRequestState;
  readonly headBranch: string;
  readonly authorLogin: string;
  readonly lastSyncedAt: Date;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface UpsertPullRequestSnapshotInput {
  id: string;
  organizationId: string;
  repositoryId: string;
  number: number;
  title: string;
  url: string;
  state: PullRequestState;
  headBranch: string;
  authorLogin: string;
  now: Date;
}

export function createPullRequestSnapshot({
  id,
  organizationId,
  repositoryId,
  number,
  title,
  url,
  state,
  headBranch,
  authorLogin,
  now,
}: UpsertPullRequestSnapshotInput): PullRequestSnapshot {
  return {
    id,
    organizationId,
    repositoryId,
    number,
    title,
    url,
    state,
    headBranch,
    authorLogin,
    lastSyncedAt: now,
    createdAt: now,
    updatedAt: now,
  };
}

export function refreshPullRequestSnapshot(
  snapshot: PullRequestSnapshot,
  update: { title: string; state: PullRequestState },
  now: Date,
): PullRequestSnapshot {
  return {
    ...snapshot,
    title: update.title,
    state: update.state,
    lastSyncedAt: now,
    updatedAt: now,
  };
}
