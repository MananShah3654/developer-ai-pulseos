import type { ConnectorSyncState, KnowledgeItem, KnowledgeItemType, TenantContext } from '@pulseos/domain';
import type { Firestore } from 'firebase-admin/firestore';

import type {
  ConnectorSyncStateRepository,
  KnowledgeItemRepository,
  KnowledgeRepositories,
} from '../repositories/knowledge-ports';
import { getFirestoreDb, KNOWLEDGE_COLLECTIONS } from './firestore-client';
import { connectorSyncStateConverter, knowledgeItemConverter } from './knowledge-converters';
import { FirestoreTenantStore } from './firestore-work-repositories';

/** Firestore knowledge/communication-connector repositories (§79). */

export class FirestoreKnowledgeItemRepository
  extends FirestoreTenantStore<KnowledgeItem>
  implements KnowledgeItemRepository
{
  constructor(db: Firestore) {
    super(db, KNOWLEDGE_COLLECTIONS.knowledgeItems, knowledgeItemConverter, 'knowledgeItem');
  }

  async findByExternalId(
    ctx: TenantContext,
    type: KnowledgeItemType,
    externalId: string,
  ): Promise<KnowledgeItem | null> {
    const [item] = await this.runQuery(
      this.scoped(ctx).where('type', '==', type).where('externalId', '==', externalId).limit(1),
    );
    return item ?? null;
  }

  async listByProject(ctx: TenantContext, projectId: string): Promise<readonly KnowledgeItem[]> {
    return this.runQuery(
      this.scoped(ctx).where('projectId', '==', projectId).orderBy('sourceUpdatedAt', 'desc'),
    );
  }

  async listByOrganization(ctx: TenantContext): Promise<readonly KnowledgeItem[]> {
    return this.runQuery(this.scoped(ctx));
  }
}

export class FirestoreConnectorSyncStateRepository
  extends FirestoreTenantStore<ConnectorSyncState>
  implements ConnectorSyncStateRepository
{
  constructor(db: Firestore) {
    super(db, KNOWLEDGE_COLLECTIONS.connectorSyncStates, connectorSyncStateConverter, 'connectorSyncState');
  }

  async findByScope(
    ctx: TenantContext,
    integrationAccountId: string,
    scopeKey: string,
  ): Promise<ConnectorSyncState | null> {
    const [state] = await this.runQuery(
      this.scoped(ctx)
        .where('integrationAccountId', '==', integrationAccountId)
        .where('scopeKey', '==', scopeKey)
        .limit(1),
    );
    return state ?? null;
  }

  async listByIntegrationAccount(
    ctx: TenantContext,
    integrationAccountId: string,
  ): Promise<readonly ConnectorSyncState[]> {
    return this.runQuery(this.scoped(ctx).where('integrationAccountId', '==', integrationAccountId));
  }
}

export function createFirestoreKnowledgeRepositories(db: Firestore = getFirestoreDb()): KnowledgeRepositories {
  return {
    knowledgeItems: new FirestoreKnowledgeItemRepository(db),
    syncStates: new FirestoreConnectorSyncStateRepository(db),
  };
}
