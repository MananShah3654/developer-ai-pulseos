import type { IntegrationAccount } from '@pulseos/domain';

import { MockSlackService } from './mock-slack-service';
import { SlackApiService } from './slack-api-service';
import type { SlackService } from './slack-service';

/** Picks the real adapter or the labelled mock, mirroring `getConfluenceService`/`getGitHubService`. */
export function getSlackService(
  account: IntegrationAccount | null,
  config: { botToken: string } | null,
): SlackService {
  if (account === null || account.mock || config === null) {
    return new MockSlackService();
  }

  return new SlackApiService({ botToken: config.botToken });
}
