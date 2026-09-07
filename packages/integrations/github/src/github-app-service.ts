import { AppError, conflictError, externalProviderError, notFoundError, rateLimitedError } from '@pulseos/shared';

import { exchangeForInstallationToken } from './app-auth';
import type {
  CheckRun,
  CheckStatus,
  CreatePullRequestInput,
  GitHubPullRequestState,
  GitHubRepositoryInfo,
  GitHubService,
  PullRequest,
  ReviewState,
  Review,
} from './github-service';

/**
 * The real GitHub App-backed adapter (§28), via GitHub's REST API. Genuine
 * implementation, unverified live — see `app-auth.ts`'s doc comment for why.
 */

const API_BASE = 'https://api.github.com';

export interface GitHubAppServiceConfig {
  readonly appId: string;
  readonly privateKeyPem: string;
  readonly installationId: string;
}

interface ApiRepository {
  readonly id: number;
  readonly owner: { readonly login: string };
  readonly name: string;
  readonly full_name: string;
  readonly default_branch: string;
  readonly html_url: string;
}

interface ApiPullRequest {
  readonly number: number;
  readonly title: string;
  readonly body: string | null;
  readonly state: 'open' | 'closed';
  readonly merged_at: string | null;
  readonly head: { readonly ref: string };
  readonly base: { readonly ref: string };
  readonly user: { readonly login: string };
  readonly html_url: string;
  readonly created_at: string;
  readonly updated_at: string;
}

interface ApiReview {
  readonly id: number;
  readonly user: { readonly login: string };
  readonly state: string;
  readonly submitted_at: string;
}

interface ApiCheckRun {
  readonly id: number;
  readonly name: string;
  readonly status: string;
  readonly conclusion: string | null;
  readonly html_url: string;
}

function toPullRequest(raw: ApiPullRequest): PullRequest {
  const state: GitHubPullRequestState = raw.merged_at !== null ? 'merged' : raw.state;

  return {
    number: raw.number,
    title: raw.title,
    body: raw.body,
    state,
    headRef: raw.head.ref,
    baseRef: raw.base.ref,
    authorLogin: raw.user.login,
    url: raw.html_url,
    createdAt: new Date(raw.created_at),
    updatedAt: new Date(raw.updated_at),
    mergedAt: raw.merged_at === null ? null : new Date(raw.merged_at),
  };
}

export class GitHubAppService implements GitHubService {
  private tokenCache: { token: string; expiresAt: Date } | null = null;

  constructor(private readonly config: GitHubAppServiceConfig) {}

  private async accessToken(): Promise<string> {
    if (this.tokenCache !== null && this.tokenCache.expiresAt.getTime() > Date.now() + 30_000) {
      return this.tokenCache.token;
    }

    const installationToken = await exchangeForInstallationToken(
      this.config.appId,
      this.config.privateKeyPem,
      this.config.installationId,
    );

    this.tokenCache = { token: installationToken.token, expiresAt: installationToken.expiresAt };
    return installationToken.token;
  }

  private async request(
    path: string,
    init?: { method?: string; body?: unknown },
  ): Promise<unknown> {
    const token = await this.accessToken();

    const response = await fetch(`${API_BASE}${path}`, {
      method: init?.method ?? 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        ...(init?.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(init?.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
    });

    if (response.status === 404) {
      throw notFoundError(`GitHub returned 404 for ${path}`, {
        code: 'github.not_found',
        details: { path },
      });
    }

    if (response.status === 429 || response.status === 403) {
      const remaining = response.headers.get('x-ratelimit-remaining');
      if (remaining === '0') {
        throw rateLimitedError('GitHub API rate limit exceeded', {
          code: 'github.rate_limited',
          details: { path, reset: response.headers.get('x-ratelimit-reset') },
        });
      }
    }

    if (!response.ok) {
      const detail = await response.text().catch(() => '');

      throw externalProviderError(`GitHub request failed: ${response.status} ${path}`, {
        code: 'github.request_failed',
        details: { path, status: response.status, body: detail.slice(0, 500) },
      });
    }

    return response.json();
  }

  async listRepositories(): Promise<readonly GitHubRepositoryInfo[]> {
    const result = (await this.request('/installation/repositories')) as {
      repositories: ApiRepository[];
    };

    return result.repositories.map((repo) => ({
      id: String(repo.id),
      owner: repo.owner.login,
      name: repo.name,
      fullName: repo.full_name,
      defaultBranch: repo.default_branch,
      url: repo.html_url,
    }));
  }

  async listPullRequests(repositoryId: string): Promise<readonly PullRequest[]> {
    const raw = (await this.request(
      `/repos/${repositoryId}/pulls?state=all&per_page=50`,
    )) as ApiPullRequest[];

    return raw.map(toPullRequest);
  }

  async getPullRequest(repositoryId: string, number: number): Promise<PullRequest> {
    const raw = (await this.request(`/repos/${repositoryId}/pulls/${number}`)) as ApiPullRequest;
    return toPullRequest(raw);
  }

  async getReviews(repositoryId: string, number: number): Promise<readonly Review[]> {
    const raw = (await this.request(
      `/repos/${repositoryId}/pulls/${number}/reviews`,
    )) as ApiReview[];

    return raw.map((review) => ({
      id: String(review.id),
      authorLogin: review.user.login,
      state: review.state as ReviewState,
      submittedAt: new Date(review.submitted_at),
    }));
  }

  async getChecks(repositoryId: string, ref: string): Promise<readonly CheckRun[]> {
    const result = (await this.request(`/repos/${repositoryId}/commits/${ref}/check-runs`)) as {
      check_runs: ApiCheckRun[];
    };

    return result.check_runs.map((check) => ({
      id: String(check.id),
      name: check.name,
      status: check.status as CheckStatus,
      conclusion: check.conclusion,
      url: check.html_url,
    }));
  }

  /**
   * §82 (Milestone 21): GitHub itself already refuses a second open PR
   * from the same branch (a real 422) — the same real-world uniqueness
   * `MockGitHubService.createPullRequest` reproduces. Re-thrown here as
   * the identical `conflictError` shape/code the mock uses, so a caller
   * (`coding-run-executor.ts`) can treat "already exists" as idempotent
   * success the same way regardless of which adapter is behind the
   * `GitHubService` interface.
   */
  async createPullRequest(input: CreatePullRequestInput): Promise<PullRequest> {
    let raw: ApiPullRequest;

    try {
      raw = (await this.request(`/repos/${input.repositoryId}/pulls`, {
        method: 'POST',
        body: {
          title: input.title,
          body: input.body,
          head: input.headBranch,
          base: input.baseBranch,
        },
      })) as ApiPullRequest;
    } catch (error) {
      if (
        error instanceof AppError &&
        error.code === 'github.request_failed' &&
        error.details?.['status'] === 422 &&
        typeof error.details?.['body'] === 'string' &&
        error.details['body'].includes('A pull request already exists')
      ) {
        throw conflictError(`A pull request already exists for branch "${input.headBranch}"`, {
          code: 'github.pull_request_already_exists',
          details: { headBranch: input.headBranch },
          cause: error,
        });
      }
      throw error;
    }

    return toPullRequest(raw);
  }
}
