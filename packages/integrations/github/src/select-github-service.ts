import type { IntegrationAccount } from '@pulseos/domain';

import { GitHubAppService } from './github-app-service';
import type { GitHubService } from './github-service';
import { MockGitHubService } from './mock-github-service';

/**
 * Picks the real adapter or the labelled mock, mirroring `getJiraService`:
 * no connection, or a connection explicitly made in mock mode, runs the
 * mock adapter.
 *
 * The installation id (needed to mint an installation access token) is
 * stored as `IntegrationAccount.cloudId` — reused rather than adding a
 * GitHub-specific field to a shared entity for one provider's naming.
 */
export function getGitHubService(
  account: IntegrationAccount | null,
  config: { appId: string; privateKeyPem: string } | null,
): GitHubService {
  if (account === null || account.mock || account.cloudId === null || config === null) {
    return new MockGitHubService();
  }

  return new GitHubAppService({
    appId: config.appId,
    privateKeyPem: config.privateKeyPem,
    installationId: account.cloudId,
  });
}
