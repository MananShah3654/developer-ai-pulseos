import 'server-only';

import type { TenantContext } from '@pulseos/domain';
import { getGitHubService, type GitHubService } from '@pulseos/integrations-github';

import { getServiceDeps } from './deps';

/** Resolves the `GitHubService` for one organization's connection — per-`ctx`, same reasoning as `getJiraServiceForOrg`. */
export async function getGitHubServiceForOrg(ctx: TenantContext): Promise<GitHubService> {
  const deps = getServiceDeps();
  const account = await deps.integrations.integrationAccounts.findByProvider(ctx, 'GITHUB');

  const appId = process.env['GITHUB_APP_ID'];
  const privateKey = process.env['GITHUB_APP_PRIVATE_KEY'];

  const config =
    appId !== undefined && privateKey !== undefined ? { appId, privateKeyPem: privateKey } : null;

  return getGitHubService(account, config);
}
