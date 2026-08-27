import type { SecretStore } from '@pulseos/auth';
import type { IntegrationAccount } from '@pulseos/domain';

import { JiraCloudService } from './jira-cloud-service';
import type { JiraService } from './jira-service';
import { MockJiraService } from './mock-jira-service';

/**
 * Picks the real adapter or the labelled mock, the same decision
 * `.env.example` documents for the org as a whole: no connection, or a
 * connection explicitly made in mock mode, runs the mock adapter — never a
 * silent substitute for a real one that was actually configured (AGENT_PROTOCOL.md).
 */
export function getJiraService(
  secretStore: SecretStore,
  account: IntegrationAccount | null,
  mockProjectKey = 'DEMO',
): JiraService {
  if (account === null || account.mock || account.accessTokenRef === null) {
    return new MockJiraService(mockProjectKey);
  }

  return new JiraCloudService(secretStore, {
    baseUrl: account.baseUrl,
    cloudId: account.cloudId,
    accessTokenRef: account.accessTokenRef,
  });
}
