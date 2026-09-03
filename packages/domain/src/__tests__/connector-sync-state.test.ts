import { describe, expect, it } from 'vitest';

import { createConnectorSyncState, recordSyncFailure, recordSyncSuccess } from '../connector-sync-state';

const NOW = new Date('2026-01-01T00:00:00.000Z');
const LATER = new Date('2026-01-01T00:10:00.000Z');

function baseState() {
  return createConnectorSyncState({
    id: 'syncstate_1',
    organizationId: 'org_1',
    integrationAccountId: 'integ_1',
    scopeKey: 'DEMO',
    now: NOW,
  });
}

describe('createConnectorSyncState', () => {
  it('starts NEVER_SYNCED with no cursor', () => {
    const state = baseState();
    expect(state.status).toBe('NEVER_SYNCED');
    expect(state.cursor).toBeNull();
    expect(state.itemsSynced).toBe(0);
  });
});

describe('recordSyncSuccess', () => {
  it('moves to HEALTHY, accumulates itemsSynced, and stores the new cursor', () => {
    let state = baseState();
    state = recordSyncSuccess(state, { cursor: 'cursor_1', itemsSynced: 5 }, NOW);
    expect(state.status).toBe('HEALTHY');
    expect(state.cursor).toBe('cursor_1');
    expect(state.itemsSynced).toBe(5);
    expect(state.lastSuccessfulSyncAt).toEqual(NOW);

    state = recordSyncSuccess(state, { cursor: null, itemsSynced: 3 }, LATER);
    expect(state.itemsSynced).toBe(8);
    expect(state.cursor).toBeNull();
  });
});

describe('recordSyncFailure', () => {
  it('moves to ERROR, keeps the last-known-good cursor (does not reset it)', () => {
    let state = baseState();
    state = recordSyncSuccess(state, { cursor: 'cursor_1', itemsSynced: 5 }, NOW);
    state = recordSyncFailure(state, 'invalid_auth: token revoked', LATER);

    expect(state.status).toBe('ERROR');
    expect(state.cursor).toBe('cursor_1');
    expect(state.lastErrorMessage).toBe('invalid_auth: token revoked');
    expect(state.lastSuccessfulSyncAt).toEqual(NOW);
  });
});
