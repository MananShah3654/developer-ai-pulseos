import type { ConnectorSyncState, KnowledgeItem, KnowledgeItemType, TenantContext } from '@pulseos/domain';

/** Repository interfaces for knowledge/communication connectors (§79, Milestone 18). */

export interface KnowledgeItemRepository {
  create(ctx: TenantContext, item: KnowledgeItem): Promise<KnowledgeItem>;
  findById(ctx: TenantContext, id: string): Promise<KnowledgeItem | null>;
  update(ctx: TenantContext, item: KnowledgeItem): Promise<KnowledgeItem>;
  /** The dedup lookup on resync. */
  findByExternalId(ctx: TenantContext, type: KnowledgeItemType, externalId: string): Promise<KnowledgeItem | null>;
  listByProject(ctx: TenantContext, projectId: string): Promise<readonly KnowledgeItem[]>;
  listByOrganization(ctx: TenantContext): Promise<readonly KnowledgeItem[]>;
}

export interface ConnectorSyncStateRepository {
  create(ctx: TenantContext, state: ConnectorSyncState): Promise<ConnectorSyncState>;
  findById(ctx: TenantContext, id: string): Promise<ConnectorSyncState | null>;
  update(ctx: TenantContext, state: ConnectorSyncState): Promise<ConnectorSyncState>;
  findByScope(ctx: TenantContext, integrationAccountId: string, scopeKey: string): Promise<ConnectorSyncState | null>;
  listByIntegrationAccount(ctx: TenantContext, integrationAccountId: string): Promise<readonly ConnectorSyncState[]>;
}

export interface KnowledgeRepositories {
  knowledgeItems: KnowledgeItemRepository;
  syncStates: ConnectorSyncStateRepository;
}
