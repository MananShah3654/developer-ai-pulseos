import type { ConnectorSyncState, KnowledgeItem, KnowledgeItemType, TenantContext } from '@pulseos/domain';

import type {
  ConnectorSyncStateRepository,
  KnowledgeItemRepository,
  KnowledgeRepositories,
} from '../repositories/knowledge-ports';
import { InMemoryTenantStore } from './in-memory-work-repositories';

/** In-memory knowledge/communication-connector repositories (§79). TEST AND LOCAL DEVELOPMENT ONLY. */

export class InMemoryKnowledgeItemRepository
  extends InMemoryTenantStore<KnowledgeItem>
  implements KnowledgeItemRepository
{
  constructor() {
    super('knowledgeItem');
  }

  async findByExternalId(
    ctx: TenantContext,
    type: KnowledgeItemType,
    externalId: string,
  ): Promise<KnowledgeItem | null> {
    return this.all(ctx).find((item) => item.type === type && item.externalId === externalId) ?? null;
  }

  async listByProject(ctx: TenantContext, projectId: string): Promise<readonly KnowledgeItem[]> {
    return this.all(ctx)
      .filter((item) => item.projectId === projectId)
      .sort((left, right) => right.sourceUpdatedAt.getTime() - left.sourceUpdatedAt.getTime());
  }

  async listByOrganization(ctx: TenantContext): Promise<readonly KnowledgeItem[]> {
    return this.all(ctx);
  }
}

export class InMemoryConnectorSyncStateRepository
  extends InMemoryTenantStore<ConnectorSyncState>
  implements ConnectorSyncStateRepository
{
  constructor() {
    super('connectorSyncState');
  }

  async findByScope(
    ctx: TenantContext,
    integrationAccountId: string,
    scopeKey: string,
  ): Promise<ConnectorSyncState | null> {
    return (
      this.all(ctx).find(
        (state) => state.integrationAccountId === integrationAccountId && state.scopeKey === scopeKey,
      ) ?? null
    );
  }

  async listByIntegrationAccount(
    ctx: TenantContext,
    integrationAccountId: string,
  ): Promise<readonly ConnectorSyncState[]> {
    return this.all(ctx).filter((state) => state.integrationAccountId === integrationAccountId);
  }
}

export function createInMemoryKnowledgeRepositories(): KnowledgeRepositories {
  return {
    knowledgeItems: new InMemoryKnowledgeItemRepository(),
    syncStates: new InMemoryConnectorSyncStateRepository(),
  };
}
