import type {
  IntegrationAccount,
  IntegrationProvider,
  JiraIssueSnapshot,
  JiraProjectMapping,
  TenantContext,
} from '@pulseos/domain';

import type {
  IntegrationAccountRepository,
  IntegrationRepositories,
  JiraIssueSnapshotRepository,
  JiraProjectMappingRepository,
} from '../repositories/integration-ports';
import { InMemoryTenantStore } from './in-memory-work-repositories';

/**
 * In-memory external-integration repositories (§10, §26).
 *
 * TEST AND LOCAL DEVELOPMENT ONLY — same labeling as `in-memory-work-repositories.ts`.
 */

export class InMemoryIntegrationAccountRepository
  extends InMemoryTenantStore<IntegrationAccount>
  implements IntegrationAccountRepository
{
  constructor() {
    super('integrationAccount');
  }

  async findByProvider(
    ctx: TenantContext,
    provider: IntegrationProvider,
  ): Promise<IntegrationAccount | null> {
    return this.all(ctx).find((account) => account.provider === provider) ?? null;
  }
}

export class InMemoryJiraProjectMappingRepository
  extends InMemoryTenantStore<JiraProjectMapping>
  implements JiraProjectMappingRepository
{
  constructor() {
    super('jiraProjectMapping');
  }

  async findByProjectId(ctx: TenantContext, projectId: string): Promise<JiraProjectMapping | null> {
    return this.all(ctx).find((mapping) => mapping.projectId === projectId) ?? null;
  }

  async listByOrganization(ctx: TenantContext): Promise<readonly JiraProjectMapping[]> {
    return this.all(ctx);
  }
}

export class InMemoryJiraIssueSnapshotRepository
  extends InMemoryTenantStore<JiraIssueSnapshot>
  implements JiraIssueSnapshotRepository
{
  constructor() {
    super('jiraIssueSnapshot');
  }

  async findByWorkItemId(
    ctx: TenantContext,
    workItemId: string,
  ): Promise<JiraIssueSnapshot | null> {
    return this.all(ctx).find((snapshot) => snapshot.workItemId === workItemId) ?? null;
  }
}

export function createInMemoryIntegrationRepositories(): IntegrationRepositories {
  return {
    integrationAccounts: new InMemoryIntegrationAccountRepository(),
    jiraProjectMappings: new InMemoryJiraProjectMappingRepository(),
    jiraIssueSnapshots: new InMemoryJiraIssueSnapshotRepository(),
  };
}
