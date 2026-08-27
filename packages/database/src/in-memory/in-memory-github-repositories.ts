import type {
  GitHubEvent,
  GitHubRepository,
  PullRequestSnapshot,
  TenantContext,
} from '@pulseos/domain';

import type {
  GitHubEventRepository,
  GitHubRepositories,
  GitHubRepositoryRepository,
  PullRequestSnapshotRepository,
} from '../repositories/github-ports';
import { clone, InMemoryTenantStore } from './in-memory-work-repositories';

/**
 * In-memory GitHub repositories (§10, §28, §50).
 *
 * TEST AND LOCAL DEVELOPMENT ONLY — same labeling as `in-memory-work-repositories.ts`.
 */

export class InMemoryGitHubRepositoryRepository
  extends InMemoryTenantStore<GitHubRepository>
  implements GitHubRepositoryRepository
{
  constructor() {
    super('githubRepository');
  }

  async listByOrganization(ctx: TenantContext): Promise<readonly GitHubRepository[]> {
    return this.all(ctx);
  }

  async findByFullName(fullName: string): Promise<GitHubRepository | null> {
    for (const repository of this.items.values()) {
      if (repository.fullName === fullName) return clone(repository);
    }
    return null;
  }
}

export class InMemoryGitHubEventRepository
  extends InMemoryTenantStore<GitHubEvent>
  implements GitHubEventRepository
{
  constructor() {
    super('githubEvent');
  }

  async findByDeliveryId(ctx: TenantContext, deliveryId: string): Promise<GitHubEvent | null> {
    return this.all(ctx).find((event) => event.deliveryId === deliveryId) ?? null;
  }
}

export class InMemoryPullRequestSnapshotRepository
  extends InMemoryTenantStore<PullRequestSnapshot>
  implements PullRequestSnapshotRepository
{
  constructor() {
    super('pullRequestSnapshot');
  }

  async listByOrganization(ctx: TenantContext): Promise<readonly PullRequestSnapshot[]> {
    return this.all(ctx);
  }

  async findByRepositoryAndNumber(
    ctx: TenantContext,
    repositoryId: string,
    number: number,
  ): Promise<PullRequestSnapshot | null> {
    return (
      this.all(ctx).find(
        (snapshot) => snapshot.repositoryId === repositoryId && snapshot.number === number,
      ) ?? null
    );
  }
}

export function createInMemoryGitHubRepositories(): GitHubRepositories {
  return {
    repositories: new InMemoryGitHubRepositoryRepository(),
    events: new InMemoryGitHubEventRepository(),
    pullRequestSnapshots: new InMemoryPullRequestSnapshotRepository(),
  };
}
