import { authorize } from '@pulseos/auth';
import type { IntegrationRepositories } from '@pulseos/database';
import {
  connectIntegration,
  createJiraProjectMapping,
  disconnectIntegration,
  type IntegrationAccount,
  type JiraProjectMapping,
  type TenantContext,
} from '@pulseos/domain';
import { notFoundError } from '@pulseos/shared';

import type { Clock, IdGenerator } from '../ports';

/**
 * Jira connection and project-mapping management (§26, §53, Milestone 6).
 *
 * Deliberately separate from `@pulseos/ai` — connecting an integration and
 * mapping a project are organization administration, authorized the same
 * way project/member management already is, not AI orchestration. The AI
 * write path (`proposeJiraAction`/`executeApproval` in `@pulseos/ai`) reads
 * what this service writes, but never writes it itself.
 */
export interface IntegrationServiceDeps {
  readonly integrations: IntegrationRepositories;
  readonly clock: Clock;
  readonly ids: IdGenerator;
}

export async function getJiraConnection(
  deps: IntegrationServiceDeps,
  ctx: TenantContext,
): Promise<IntegrationAccount | null> {
  authorize(ctx, 'jira.read');

  const account = await deps.integrations.integrationAccounts.findByProvider(ctx, 'JIRA');
  return account !== null && account.status !== 'DISCONNECTED' ? account : null;
}

/** The "leave blank to run the labelled mock adapter instead" path — connects without real OAuth. */
export async function connectJiraMock(
  deps: IntegrationServiceDeps,
  ctx: TenantContext,
  connectedByUserId: string,
): Promise<IntegrationAccount> {
  authorize(ctx, 'jira.write');

  const existing = await deps.integrations.integrationAccounts.findByProvider(ctx, 'JIRA');
  if (existing !== null && existing.mock && existing.status === 'CONNECTED') return existing;

  const account = connectIntegration({
    id: existing?.id ?? deps.ids.next('integ'),
    organizationId: ctx.organizationId,
    provider: 'JIRA',
    mock: true,
    baseUrl: 'https://mock-jira.local',
    connectedByUserId,
    now: deps.clock.now(),
  });

  // Reuse the existing document (via its id) on reconnect rather than
  // creating a second one — `findByProvider` has no defined ordering among
  // duplicates, so a stray second document would make future lookups
  // ambiguous.
  if (existing === null) return deps.integrations.integrationAccounts.create(ctx, account);
  return deps.integrations.integrationAccounts.update(ctx, {
    ...account,
    createdAt: existing.createdAt,
  });
}

/** Disconnects the organization's Jira connection, if any (soft state change — no data deleted). */
export async function disconnectJira(
  deps: IntegrationServiceDeps,
  ctx: TenantContext,
): Promise<IntegrationAccount> {
  authorize(ctx, 'jira.write');

  const account = await deps.integrations.integrationAccounts.findByProvider(ctx, 'JIRA');

  if (account === null) {
    throw notFoundError('No Jira connection for this organization', {
      code: 'jira.not_connected',
      userMessage: 'There is no Jira connection to disconnect.',
    });
  }

  return deps.integrations.integrationAccounts.update(
    ctx,
    disconnectIntegration(account, deps.clock.now()),
  );
}

export interface SaveJiraConnectionInput {
  readonly baseUrl: string;
  readonly cloudId: string | null;
  readonly accessTokenRef: string;
  readonly refreshTokenRef: string | null;
  readonly tokenExpiresAt: Date | null;
  readonly scopes: readonly string[];
  readonly connectedByUserId: string;
}

/** The real OAuth callback path — token *references* only (§53), never a raw token. */
export async function saveJiraConnection(
  deps: IntegrationServiceDeps,
  ctx: TenantContext,
  input: SaveJiraConnectionInput,
): Promise<IntegrationAccount> {
  authorize(ctx, 'jira.write');

  const existing = await deps.integrations.integrationAccounts.findByProvider(ctx, 'JIRA');

  const account = connectIntegration({
    id: existing?.id ?? deps.ids.next('integ'),
    organizationId: ctx.organizationId,
    provider: 'JIRA',
    mock: false,
    baseUrl: input.baseUrl,
    cloudId: input.cloudId,
    scopes: input.scopes,
    accessTokenRef: input.accessTokenRef,
    refreshTokenRef: input.refreshTokenRef,
    tokenExpiresAt: input.tokenExpiresAt,
    connectedByUserId: input.connectedByUserId,
    now: deps.clock.now(),
  });

  if (existing === null) return deps.integrations.integrationAccounts.create(ctx, account);
  return deps.integrations.integrationAccounts.update(ctx, {
    ...account,
    createdAt: existing.createdAt,
  });
}

export interface MapProjectToJiraInput {
  readonly projectId: string;
  readonly jiraProjectKey: string;
}

export async function mapProjectToJira(
  deps: IntegrationServiceDeps,
  ctx: TenantContext,
  input: MapProjectToJiraInput,
): Promise<JiraProjectMapping> {
  authorize(ctx, 'jira.write');

  const account = await deps.integrations.integrationAccounts.findByProvider(ctx, 'JIRA');

  if (account === null) {
    throw notFoundError('No Jira connection for this organization', {
      code: 'jira.not_connected',
      userMessage: 'Connect Jira before mapping a project to it.',
    });
  }

  const existing = await deps.integrations.jiraProjectMappings.findByProjectId(
    ctx,
    input.projectId,
  );
  const now = deps.clock.now();

  if (existing !== null) {
    return deps.integrations.jiraProjectMappings.update(ctx, {
      ...existing,
      jiraProjectKey: input.jiraProjectKey.toUpperCase(),
      updatedAt: now,
    });
  }

  const mapping = createJiraProjectMapping({
    id: deps.ids.next('jmap'),
    organizationId: ctx.organizationId,
    projectId: input.projectId,
    jiraProjectKey: input.jiraProjectKey,
    integrationAccountId: account.id,
    now,
  });

  return deps.integrations.jiraProjectMappings.create(ctx, mapping);
}

export async function listJiraProjectMappings(
  deps: IntegrationServiceDeps,
  ctx: TenantContext,
): Promise<readonly JiraProjectMapping[]> {
  authorize(ctx, 'jira.read');

  return deps.integrations.jiraProjectMappings.listByOrganization(ctx);
}
