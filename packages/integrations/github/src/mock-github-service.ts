import { notFoundError } from '@pulseos/shared';

import type {
  CheckRun,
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

  /** Test/demo seam — not part of `GitHubService`, since real GitHub never lets a caller create a PR through this read-only interface. */
  seedPullRequest(pr: PullRequest): void {
    this.pullRequests.set(pr.number, pr);
  }
}
