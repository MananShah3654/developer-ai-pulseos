import type {
  IntegrationAccount,
  IntegrationProvider,
  JiraIssueSnapshot,
  JiraProjectMapping,
  TenantContext,
} from '@pulseos/domain';

/** Repository interfaces for external integrations (§10, §26). */

export interface IntegrationAccountRepository {
  create(ctx: TenantContext, account: IntegrationAccount): Promise<IntegrationAccount>;
  findById(ctx: TenantContext, id: string): Promise<IntegrationAccount | null>;
  update(ctx: TenantContext, account: IntegrationAccount): Promise<IntegrationAccount>;
  findByProvider(
    ctx: TenantContext,
    provider: IntegrationProvider,
  ): Promise<IntegrationAccount | null>;
}

export interface JiraProjectMappingRepository {
  create(ctx: TenantContext, mapping: JiraProjectMapping): Promise<JiraProjectMapping>;
  findById(ctx: TenantContext, id: string): Promise<JiraProjectMapping | null>;
  update(ctx: TenantContext, mapping: JiraProjectMapping): Promise<JiraProjectMapping>;
  findByProjectId(ctx: TenantContext, projectId: string): Promise<JiraProjectMapping | null>;
  listByOrganization(ctx: TenantContext): Promise<readonly JiraProjectMapping[]>;
}

export interface JiraIssueSnapshotRepository {
  create(ctx: TenantContext, snapshot: JiraIssueSnapshot): Promise<JiraIssueSnapshot>;
  findById(ctx: TenantContext, id: string): Promise<JiraIssueSnapshot | null>;
  update(ctx: TenantContext, snapshot: JiraIssueSnapshot): Promise<JiraIssueSnapshot>;
  findByWorkItemId(ctx: TenantContext, workItemId: string): Promise<JiraIssueSnapshot | null>;
}

export interface IntegrationRepositories {
  integrationAccounts: IntegrationAccountRepository;
  jiraProjectMappings: JiraProjectMappingRepository;
  jiraIssueSnapshots: JiraIssueSnapshotRepository;
}
