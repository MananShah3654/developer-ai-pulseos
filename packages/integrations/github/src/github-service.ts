/**
 * Provider-independent GitHub interface (§28).
 *
 * Read-only by design — nothing in this milestone writes to GitHub. Same
 * deviation from the illustrative TypeScript as `JiraService`: no
 * `TenantContext` parameter, because a `GitHubService` instance is
 * constructed per connected `IntegrationAccount`, already bound to one
 * org's installation.
 */

export interface GitHubRepositoryInfo {
  readonly id: string;
  readonly owner: string;
  readonly name: string;
  readonly fullName: string;
  readonly defaultBranch: string;
  readonly url: string;
}

export const PULL_REQUEST_STATES = ['open', 'closed', 'merged'] as const;
export type GitHubPullRequestState = (typeof PULL_REQUEST_STATES)[number];

export interface PullRequest {
  readonly number: number;
  readonly title: string;
  readonly body: string | null;
  readonly state: GitHubPullRequestState;
  readonly headRef: string;
  readonly baseRef: string;
  readonly authorLogin: string;
  readonly url: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly mergedAt: Date | null;
}

export const REVIEW_STATES = [
  'APPROVED',
  'CHANGES_REQUESTED',
  'COMMENTED',
  'PENDING',
  'DISMISSED',
] as const;
export type ReviewState = (typeof REVIEW_STATES)[number];

export interface Review {
  readonly id: string;
  readonly authorLogin: string;
  readonly state: ReviewState;
  readonly submittedAt: Date;
}

export const CHECK_STATUSES = ['queued', 'in_progress', 'completed'] as const;
export type CheckStatus = (typeof CHECK_STATUSES)[number];

export interface CheckRun {
  readonly id: string;
  readonly name: string;
  readonly status: CheckStatus;
  readonly conclusion: string | null;
  readonly url: string;
}

export interface GitHubService {
  listRepositories(): Promise<readonly GitHubRepositoryInfo[]>;
  listPullRequests(repositoryId: string): Promise<readonly PullRequest[]>;
  getPullRequest(repositoryId: string, number: number): Promise<PullRequest>;
  getReviews(repositoryId: string, number: number): Promise<readonly Review[]>;
  getChecks(repositoryId: string, ref: string): Promise<readonly CheckRun[]>;
}
