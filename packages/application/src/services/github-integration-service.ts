import { authorize } from '@pulseos/auth';
import type { GitHubRepositories, IntegrationRepositories } from '@pulseos/database';
import {
  connectGitHubRepository,
  connectIntegration,
  disconnectIntegration,
  type GitHubRepository,
  type IntegrationAccount,
  type PullRequestSnapshot,
  type TenantContext,
} from '@pulseos/domain';
import { notFoundError } from '@pulseos/shared';

import type { Clock, IdGenerator } from '../ports';

/**
 * GitHub App connection and repository selection (§28, Milestone 7).
 *
 * Gated on `organization.manage` for the two mutating actions rather than
 * `github.read`: the permission matrix (Milestone 1) gives `github.read` to
 * every internal role, including Developer/QA, but there is no
 * `github.write` permission — unlike Jira, this MVP never writes to
 * GitHub, so the matrix never needed one. Reusing `github.read` to gate
 * "install an App on the organization's repos" would let a Developer do
 * something only an Owner should; `organization.manage` (Owner-only) is the
 * closest existing permission that actually matches the blast radius,
 * without touching the permission matrix itself (an authorization change,
 * per AGENT_PROTOCOL.md's human-approval gate).
 */
export interface GitHubIntegrationServiceDeps {
  readonly integrations: IntegrationRepositories;
  readonly github: GitHubRepositories;
  readonly clock: Clock;
  readonly ids: IdGenerator;
}

export async function getGitHubConnection(
  deps: GitHubIntegrationServiceDeps,
  ctx: TenantContext,
): Promise<IntegrationAccount | null> {
  authorize(ctx, 'github.read');

  const account = await deps.integrations.integrationAccounts.findByProvider(ctx, 'GITHUB');
  return account !== null && account.status !== 'DISCONNECTED' ? account : null;
}

/** The "leave blank to run the labelled mock adapter instead" path — connects without a real GitHub App. */
export async function connectGitHubMock(
  deps: GitHubIntegrationServiceDeps,
  ctx: TenantContext,
  connectedByUserId: string,
): Promise<IntegrationAccount> {
  authorize(ctx, 'organization.manage');

  const existing = await deps.integrations.integrationAccounts.findByProvider(ctx, 'GITHUB');
  if (existing !== null && existing.mock && existing.status === 'CONNECTED') return existing;

  const account = connectIntegration({
    id: existing?.id ?? deps.ids.next('integ'),
    organizationId: ctx.organizationId,
    provider: 'GITHUB',
    mock: true,
    baseUrl: 'https://github.com',
    cloudId: 'mock-installation',
    connectedByUserId,
    now: deps.clock.now(),
  });

  if (existing === null) return deps.integrations.integrationAccounts.create(ctx, account);
  return deps.integrations.integrationAccounts.update(ctx, {
    ...account,
    createdAt: existing.createdAt,
  });
}

/** Disconnects the organization's GitHub connection, if any (soft state change — no data deleted). */
export async function disconnectGitHub(
  deps: GitHubIntegrationServiceDeps,
  ctx: TenantContext,
): Promise<IntegrationAccount> {
  authorize(ctx, 'organization.manage');

  const account = await deps.integrations.integrationAccounts.findByProvider(ctx, 'GITHUB');

  if (account === null) {
    throw notFoundError('No GitHub connection for this organization', {
      code: 'github.not_connected',
      userMessage: 'There is no GitHub connection to disconnect.',
    });
  }

  return deps.integrations.integrationAccounts.update(
    ctx,
    disconnectIntegration(account, deps.clock.now()),
  );
}

export interface SaveGitHubInstallationInput {
  readonly installationId: string;
  readonly connectedByUserId: string;
}

/** The real App-installation callback path — the installation id is all that's needed; no token to store (§28 App auth is JWT-per-call, not a stored user token). */
export async function saveGitHubInstallation(
  deps: GitHubIntegrationServiceDeps,
  ctx: TenantContext,
  input: SaveGitHubInstallationInput,
): Promise<IntegrationAccount> {
  authorize(ctx, 'organization.manage');

  const existing = await deps.integrations.integrationAccounts.findByProvider(ctx, 'GITHUB');

  const account = connectIntegration({
    id: existing?.id ?? deps.ids.next('integ'),
    organizationId: ctx.organizationId,
    provider: 'GITHUB',
    mock: false,
    baseUrl: 'https://github.com',
    cloudId: input.installationId,
    connectedByUserId: input.connectedByUserId,
    now: deps.clock.now(),
  });

  if (existing === null) return deps.integrations.integrationAccounts.create(ctx, account);
  return deps.integrations.integrationAccounts.update(ctx, {
    ...account,
    createdAt: existing.createdAt,
  });
}

export interface TrackGitHubRepositoryInput {
  readonly owner: string;
  readonly name: string;
  readonly defaultBranch: string;
  readonly url: string;
}

export async function trackGitHubRepository(
  deps: GitHubIntegrationServiceDeps,
  ctx: TenantContext,
  input: TrackGitHubRepositoryInput,
): Promise<GitHubRepository> {
  authorize(ctx, 'organization.manage');

  const account = await deps.integrations.integrationAccounts.findByProvider(ctx, 'GITHUB');

  if (account === null) {
    throw notFoundError('No GitHub connection for this organization', {
      code: 'github.not_connected',
      userMessage: 'Connect GitHub before selecting a repository to track.',
    });
  }

  const repository = connectGitHubRepository({
    id: deps.ids.next('ghrepo'),
    organizationId: ctx.organizationId,
    integrationAccountId: account.id,
    owner: input.owner,
    name: input.name,
    defaultBranch: input.defaultBranch,
    url: input.url,
    now: deps.clock.now(),
  });

  return deps.github.repositories.create(ctx, repository);
}

export async function listTrackedGitHubRepositories(
  deps: GitHubIntegrationServiceDeps,
  ctx: TenantContext,
): Promise<readonly GitHubRepository[]> {
  authorize(ctx, 'github.read');

  return deps.github.repositories.listByOrganization(ctx);
}

export async function listPullRequestSnapshots(
  deps: GitHubIntegrationServiceDeps,
  ctx: TenantContext,
): Promise<readonly PullRequestSnapshot[]> {
  authorize(ctx, 'github.read');

  return deps.github.pullRequestSnapshots.listByOrganization(ctx);
}
