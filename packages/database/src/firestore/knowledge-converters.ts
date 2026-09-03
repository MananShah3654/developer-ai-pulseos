import type { ConnectorSyncState, KnowledgeItem } from '@pulseos/domain';
import { Timestamp } from 'firebase-admin/firestore';

/** Domain <-> Firestore mapping for knowledge/communication connectors (§79). */

type Doc = Record<string, unknown>;

function toDate(value: unknown, field: string): Date {
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;

  throw new Error(`Expected a timestamp for ${field}, received ${typeof value}`);
}

function toOptionalDate(value: unknown, field: string): Date | null {
  return value === null || value === undefined ? null : toDate(value, field);
}

function toOptionalTimestamp(value: Date | null): Timestamp | null {
  return value === null ? null : Timestamp.fromDate(value);
}

function requireString(value: unknown, field: string): string {
  if (typeof value !== 'string') {
    throw new Error(`Expected a string for ${field}, received ${typeof value}`);
  }
  return value;
}

function optionalString(value: unknown): string | null {
  return value === null || value === undefined ? null : String(value);
}

function requireNumber(value: unknown, field: string): number {
  if (typeof value !== 'number') {
    throw new Error(`Expected a number for ${field}, received ${typeof value}`);
  }
  return value;
}

export const knowledgeItemConverter = {
  toDoc(item: KnowledgeItem): Doc {
    return {
      organizationId: item.organizationId,
      projectId: item.projectId,
      integrationAccountId: item.integrationAccountId,
      type: item.type,
      externalId: item.externalId,
      title: item.title,
      url: item.url,
      excerpt: item.excerpt,
      authorExternalName: item.authorExternalName,
      sourceUpdatedAt: Timestamp.fromDate(item.sourceUpdatedAt),
      syncedAt: Timestamp.fromDate(item.syncedAt),
      createdAt: Timestamp.fromDate(item.createdAt),
    };
  },

  fromDoc(id: string, doc: Doc): KnowledgeItem {
    return {
      id,
      organizationId: requireString(doc['organizationId'], 'knowledgeItem.organizationId'),
      projectId: requireString(doc['projectId'], 'knowledgeItem.projectId'),
      integrationAccountId: requireString(doc['integrationAccountId'], 'knowledgeItem.integrationAccountId'),
      type: requireString(doc['type'], 'knowledgeItem.type') as KnowledgeItem['type'],
      externalId: requireString(doc['externalId'], 'knowledgeItem.externalId'),
      title: requireString(doc['title'], 'knowledgeItem.title'),
      url: optionalString(doc['url']),
      excerpt: requireString(doc['excerpt'], 'knowledgeItem.excerpt'),
      authorExternalName: optionalString(doc['authorExternalName']),
      sourceUpdatedAt: toDate(doc['sourceUpdatedAt'], 'knowledgeItem.sourceUpdatedAt'),
      syncedAt: toDate(doc['syncedAt'], 'knowledgeItem.syncedAt'),
      createdAt: toDate(doc['createdAt'], 'knowledgeItem.createdAt'),
    };
  },
};

export const connectorSyncStateConverter = {
  toDoc(state: ConnectorSyncState): Doc {
    return {
      organizationId: state.organizationId,
      integrationAccountId: state.integrationAccountId,
      scopeKey: state.scopeKey,
      status: state.status,
      cursor: state.cursor,
      lastSuccessfulSyncAt: toOptionalTimestamp(state.lastSuccessfulSyncAt),
      lastAttemptAt: toOptionalTimestamp(state.lastAttemptAt),
      lastErrorMessage: state.lastErrorMessage,
      itemsSynced: state.itemsSynced,
      createdAt: Timestamp.fromDate(state.createdAt),
      updatedAt: Timestamp.fromDate(state.updatedAt),
    };
  },

  fromDoc(id: string, doc: Doc): ConnectorSyncState {
    return {
      id,
      organizationId: requireString(doc['organizationId'], 'connectorSyncState.organizationId'),
      integrationAccountId: requireString(doc['integrationAccountId'], 'connectorSyncState.integrationAccountId'),
      scopeKey: requireString(doc['scopeKey'], 'connectorSyncState.scopeKey'),
      status: requireString(doc['status'], 'connectorSyncState.status') as ConnectorSyncState['status'],
      cursor: optionalString(doc['cursor']),
      lastSuccessfulSyncAt: toOptionalDate(doc['lastSuccessfulSyncAt'], 'connectorSyncState.lastSuccessfulSyncAt'),
      lastAttemptAt: toOptionalDate(doc['lastAttemptAt'], 'connectorSyncState.lastAttemptAt'),
      lastErrorMessage: optionalString(doc['lastErrorMessage']),
      itemsSynced: requireNumber(doc['itemsSynced'], 'connectorSyncState.itemsSynced'),
      createdAt: toDate(doc['createdAt'], 'connectorSyncState.createdAt'),
      updatedAt: toDate(doc['updatedAt'], 'connectorSyncState.updatedAt'),
    };
  },
};
