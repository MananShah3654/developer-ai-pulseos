import 'server-only';

import type { TenantContext } from '@pulseos/domain';
import { getJiraService, type JiraService } from '@pulseos/integrations-jira';

import { getServiceDeps } from './deps';

/**
 * Resolves the `JiraService` for one organization's connection.
 *
 * Unlike the rest of `getServiceDeps()`, this is per-`ctx` rather than a
 * singleton: which adapter to use (real vs. the labelled mock) depends on
 * that organization's `IntegrationAccount`, which does not exist until a
 * request resolves a tenant context.
 */
export async function getJiraServiceForOrg(ctx: TenantContext): Promise<JiraService> {
  const deps = getServiceDeps();
  const account = await deps.integrations.integrationAccounts.findByProvider(ctx, 'JIRA');

  return getJiraService(deps.secrets, account);
}
