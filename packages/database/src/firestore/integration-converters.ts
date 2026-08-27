import type {
  IntegrationAccount,
  IntegrationProvider,
  IntegrationStatus,
  JiraIssueSnapshot,
  JiraProjectMapping,
} from '@pulseos/domain';
import { Timestamp } from 'firebase-admin/firestore';

/** Domain <-> Firestore mapping for external integrations (§10, §26, §53). */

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

export const integrationAccountConverter = {
  toDoc(account: IntegrationAccount): Doc {
    return {
      organizationId: account.organizationId,
      provider: account.provider,
      status: account.status,
      mock: account.mock,
      baseUrl: account.baseUrl,
      cloudId: account.cloudId,
      scopes: [...account.scopes],
      // Only SecretStore *references* are ever written here — never a token
      // value (§53). See `IntegrationAccount`'s own doc comment.
      accessTokenRef: account.accessTokenRef,
      refreshTokenRef: account.refreshTokenRef,
      tokenExpiresAt: toOptionalTimestamp(account.tokenExpiresAt),
      connectedByUserId: account.connectedByUserId,
      connectedAt: Timestamp.fromDate(account.connectedAt),
      errorMessage: account.errorMessage,
      createdAt: Timestamp.fromDate(account.createdAt),
      updatedAt: Timestamp.fromDate(account.updatedAt),
    };
  },

  fromDoc(id: string, doc: Doc): IntegrationAccount {
    const scopes = Array.isArray(doc['scopes']) ? doc['scopes'] : [];

    return {
      id,
      organizationId: requireString(doc['organizationId'], 'integrationAccount.organizationId'),
      provider: requireString(
        doc['provider'],
        'integrationAccount.provider',
      ) as IntegrationProvider,
      status: requireString(doc['status'], 'integrationAccount.status') as IntegrationStatus,
      mock: Boolean(doc['mock']),
      baseUrl: requireString(doc['baseUrl'], 'integrationAccount.baseUrl'),
      cloudId: optionalString(doc['cloudId']),
      scopes: scopes.map((scope) => String(scope)),
      accessTokenRef: optionalString(doc['accessTokenRef']),
      refreshTokenRef: optionalString(doc['refreshTokenRef']),
      tokenExpiresAt: toOptionalDate(doc['tokenExpiresAt'], 'integrationAccount.tokenExpiresAt'),
      connectedByUserId: requireString(
        doc['connectedByUserId'],
        'integrationAccount.connectedByUserId',
      ),
      connectedAt: toDate(doc['connectedAt'], 'integrationAccount.connectedAt'),
      errorMessage: optionalString(doc['errorMessage']),
      createdAt: toDate(doc['createdAt'], 'integrationAccount.createdAt'),
      updatedAt: toDate(doc['updatedAt'], 'integrationAccount.updatedAt'),
    };
  },
};

export const jiraProjectMappingConverter = {
  toDoc(mapping: JiraProjectMapping): Doc {
    return {
      organizationId: mapping.organizationId,
      projectId: mapping.projectId,
      jiraProjectKey: mapping.jiraProjectKey,
      integrationAccountId: mapping.integrationAccountId,
      createdAt: Timestamp.fromDate(mapping.createdAt),
      updatedAt: Timestamp.fromDate(mapping.updatedAt),
    };
  },

  fromDoc(id: string, doc: Doc): JiraProjectMapping {
    return {
      id,
      organizationId: requireString(doc['organizationId'], 'jiraProjectMapping.organizationId'),
      projectId: requireString(doc['projectId'], 'jiraProjectMapping.projectId'),
      jiraProjectKey: requireString(doc['jiraProjectKey'], 'jiraProjectMapping.jiraProjectKey'),
      integrationAccountId: requireString(
        doc['integrationAccountId'],
        'jiraProjectMapping.integrationAccountId',
      ),
      createdAt: toDate(doc['createdAt'], 'jiraProjectMapping.createdAt'),
      updatedAt: toDate(doc['updatedAt'], 'jiraProjectMapping.updatedAt'),
    };
  },
};

export const jiraIssueSnapshotConverter = {
  toDoc(snapshot: JiraIssueSnapshot): Doc {
    return {
      organizationId: snapshot.organizationId,
      workItemId: snapshot.workItemId,
      jiraIssueId: snapshot.jiraIssueId,
      jiraKey: snapshot.jiraKey,
      summary: snapshot.summary,
      status: snapshot.status,
      url: snapshot.url,
      lastSyncedAt: Timestamp.fromDate(snapshot.lastSyncedAt),
      createdAt: Timestamp.fromDate(snapshot.createdAt),
      updatedAt: Timestamp.fromDate(snapshot.updatedAt),
    };
  },

  fromDoc(id: string, doc: Doc): JiraIssueSnapshot {
    return {
      id,
      organizationId: requireString(doc['organizationId'], 'jiraIssueSnapshot.organizationId'),
      workItemId: requireString(doc['workItemId'], 'jiraIssueSnapshot.workItemId'),
      jiraIssueId: requireString(doc['jiraIssueId'], 'jiraIssueSnapshot.jiraIssueId'),
      jiraKey: requireString(doc['jiraKey'], 'jiraIssueSnapshot.jiraKey'),
      summary: requireString(doc['summary'], 'jiraIssueSnapshot.summary'),
      status: requireString(doc['status'], 'jiraIssueSnapshot.status'),
      url: optionalString(doc['url']),
      lastSyncedAt: toDate(doc['lastSyncedAt'], 'jiraIssueSnapshot.lastSyncedAt'),
      createdAt: toDate(doc['createdAt'], 'jiraIssueSnapshot.createdAt'),
      updatedAt: toDate(doc['updatedAt'], 'jiraIssueSnapshot.updatedAt'),
    };
  },
};
