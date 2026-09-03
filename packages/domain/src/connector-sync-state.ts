/**
 * `ConnectorSyncState` (§79, Milestone 18) — cursor and health per synced
 * scope (a Confluence space, a Slack channel), reused by every connector
 * rather than a bespoke health tracker per source. Revoked-token and
 * rate-limit handling both land here: a sync failure records a real error
 * and flips status to `ERROR` without losing the last-known-good cursor.
 */

export const CONNECTOR_SYNC_STATUSES = ['NEVER_SYNCED', 'HEALTHY', 'ERROR'] as const;
export type ConnectorSyncStatus = (typeof CONNECTOR_SYNC_STATUSES)[number];

export interface ConnectorSyncState {
  readonly id: string;
  readonly organizationId: string;
  readonly integrationAccountId: string;
  readonly scopeKey: string;
  readonly status: ConnectorSyncStatus;
  readonly cursor: string | null;
  readonly lastSuccessfulSyncAt: Date | null;
  readonly lastAttemptAt: Date | null;
  readonly lastErrorMessage: string | null;
  readonly itemsSynced: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface CreateConnectorSyncStateInput {
  id: string;
  organizationId: string;
  integrationAccountId: string;
  scopeKey: string;
  now: Date;
}

export function createConnectorSyncState({
  id,
  organizationId,
  integrationAccountId,
  scopeKey,
  now,
}: CreateConnectorSyncStateInput): ConnectorSyncState {
  return {
    id,
    organizationId,
    integrationAccountId,
    scopeKey,
    status: 'NEVER_SYNCED',
    cursor: null,
    lastSuccessfulSyncAt: null,
    lastAttemptAt: null,
    lastErrorMessage: null,
    itemsSynced: 0,
    createdAt: now,
    updatedAt: now,
  };
}

export function recordSyncSuccess(
  state: ConnectorSyncState,
  input: { cursor: string | null; itemsSynced: number },
  now: Date,
): ConnectorSyncState {
  return {
    ...state,
    status: 'HEALTHY',
    cursor: input.cursor,
    lastSuccessfulSyncAt: now,
    lastAttemptAt: now,
    lastErrorMessage: null,
    itemsSynced: state.itemsSynced + input.itemsSynced,
    updatedAt: now,
  };
}

/** A revoked token or rate limit lands here — the cursor is preserved so the next successful sync resumes rather than restarting. */
export function recordSyncFailure(state: ConnectorSyncState, errorMessage: string, now: Date): ConnectorSyncState {
  return { ...state, status: 'ERROR', lastAttemptAt: now, lastErrorMessage: errorMessage, updatedAt: now };
}
