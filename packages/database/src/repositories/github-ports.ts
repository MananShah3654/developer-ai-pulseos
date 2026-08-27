import type {
  GitHubEvent,
  GitHubRepository,
  PullRequestSnapshot,
  TenantContext,
} from '@pulseos/domain';

/** Repository interfaces for GitHub integration (§10, §28, §50). */

export interface GitHubRepositoryRepository {
  create(ctx: TenantContext, repository: GitHubRepository): Promise<GitHubRepository>;
  findById(ctx: TenantContext, id: string): Promise<GitHubRepository | null>;
  listByOrganization(ctx: TenantContext): Promise<readonly GitHubRepository[]>;
  /**
   * @precontext Webhook processing resolves which organization a payload
   * belongs to from `repository.full_name` alone — no `TenantContext`
   * exists yet, since there is no authenticated user, only a verified
   * signature. Same rationale as `OrganizationRepository.findBySlug`.
   */
  findByFullName(fullName: string): Promise<GitHubRepository | null>;
}

export interface GitHubEventRepository {
  create(ctx: TenantContext, event: GitHubEvent): Promise<GitHubEvent>;
  /** The idempotency check (§50) — always called before any processing. */
  findByDeliveryId(ctx: TenantContext, deliveryId: string): Promise<GitHubEvent | null>;
}

export interface PullRequestSnapshotRepository {
  create(ctx: TenantContext, snapshot: PullRequestSnapshot): Promise<PullRequestSnapshot>;
  update(ctx: TenantContext, snapshot: PullRequestSnapshot): Promise<PullRequestSnapshot>;
  findByRepositoryAndNumber(
    ctx: TenantContext,
    repositoryId: string,
    number: number,
  ): Promise<PullRequestSnapshot | null>;
  /** Milestone 10's delivery signals need every tracked PR at once, not one repo/number at a time. */
  listByOrganization(ctx: TenantContext): Promise<readonly PullRequestSnapshot[]>;
}

export interface GitHubRepositories {
  repositories: GitHubRepositoryRepository;
  events: GitHubEventRepository;
  pullRequestSnapshots: PullRequestSnapshotRepository;
}
