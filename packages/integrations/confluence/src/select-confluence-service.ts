import type { IntegrationAccount } from '@pulseos/domain';

import { ConfluenceCloudService } from './confluence-cloud-service';
import type { ConfluenceService } from './confluence-service';
import { MockConfluenceService } from './mock-confluence-service';

/** Picks the real adapter or the labelled mock, mirroring `getJiraService`/`getGitHubService`. */
export function getConfluenceService(
  account: IntegrationAccount | null,
  config: { email: string; apiToken: string } | null,
): ConfluenceService {
  if (account === null || account.mock || config === null) {
    return new MockConfluenceService();
  }

  return new ConfluenceCloudService({ baseUrl: account.baseUrl, email: config.email, apiToken: config.apiToken });
}
