import { conflictError, notFoundError } from '@pulseos/shared';

import type {
  CheckRun,
  CreatePullRequestInput,
  GitHubRepositoryInfo,
  GitHubService,
  PullRequest,
  Review,
} from './github-service';

/**
 * The labelled mock GitHub adapter (`.env.example`: "leave blank to run the
 * labelled mock adapter instead") — used automatically when no real GitHub
 * App is configured. Seeded with one repository so a webhook payload
 * referencing it can actually resolve during local development.
 */
export class MockGitHubService implements GitHubService {
  private readonly repository: GitHubRepositoryInfo;
  private readonly pullRequests = new Map<number, PullRequest>();
  private readonly openBranches = new Set<string>();
  private nextPrNumber = 1;

  constructor(repositoryId = 'repo_demo', fullName = 'acme-demo/payment-platform') {
    const [owner, name] = fullName.split('/');

    this.repository = {
      id: repositoryId,
      owner: owner ?? 'acme-demo',
      name: name ?? 'payment-platform',
      fullName,
      defaultBranch: 'main',
      url: `https://github.com/${fullName}`,
    };
  }

  async listRepositories(): Promise<readonly GitHubRepositoryInfo[]> {
    return [this.repository];
  }

  async listPullRequests(): Promise<readonly PullRequest[]> {
    return [...this.pullRequests.values()];
  }

  async getPullRequest(repositoryId: string, number: number): Promise<PullRequest> {
    const pr = this.pullRequests.get(number);

    if (pr === undefined) {
      throw notFoundError(`No mock pull request #${number}`, {
        code: 'github.pull_request_not_found',
        details: { repositoryId, number },
      });
    }

    return pr;
  }

  async getReviews(): Promise<readonly Review[]> {
    return [];
  }

  async getChecks(): Promise<readonly CheckRun[]> {
    return [];
  }

  /** Test/demo seam for the webhook-driven correlation tests, which need a PR to already exist rather than being created through this service. */
  seedPullRequest(pr: PullRequest): void {
    this.pullRequests.set(pr.number, pr);
  }

  /**
   * Real working code, not a stub: rejects a second open PR from the same
   * branch (§77's duplicate-PR negative test), same shape a real
   * `POST /repos/.../pulls` call would return (a 422 for an existing PR).
   */
  async createPullRequest(input: CreatePullRequestInput): Promise<PullRequest> {
    if (this.openBranches.has(input.headBranch)) {
      throw conflictError(`A pull request already exists for branch "${input.headBranch}"`, {
        code: 'github.pull_request_already_exists',
        details: { headBranch: input.headBranch },
      });
    }

    const now = new Date();
    const pr: PullRequest = {
      number: this.nextPrNumber++,
      title: input.title,
      body: input.body,
      state: 'open',
      headRef: input.headBranch,
      baseRef: input.baseBranch,
      authorLogin: 'pulseos-developer-agent',
      url: `https://github.com/${this.repository.fullName}/pull/${this.nextPrNumber - 1}`,
      createdAt: now,
      updatedAt: now,
      mergedAt: null,
    };

    this.pullRequests.set(pr.number, pr);
    this.openBranches.add(input.headBranch);

    return pr;
  }
}
