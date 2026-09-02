import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * MILESTONE 12 REQUIRED TEST: OAuth CSRF state/nonce binding (§52).
 *
 * The org slug alone used to be `state` — guessable, and lets an attacker's
 * OAuth attempt be completed by tricking a different, legitimately-
 * authorized session. These tests are written as attacks on that binding,
 * not just happy-path round trips.
 */

const store = new Map<string, string>();

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (store.has(name) ? { name, value: store.get(name)! } : undefined),
    set: (name: string, value: string) => {
      store.set(name, value);
    },
    delete: (name: string) => {
      store.delete(name);
    },
  }),
}));

const { beginOAuthState, consumeOAuthState } = await import('../oauth-state');

describe('OAuth state CSRF protection', () => {
  beforeEach(() => {
    store.clear();
  });

  it('round-trips: a state issued by beginOAuthState is accepted and returns the slug', async () => {
    const state = await beginOAuthState('jira_oauth_state', 'acme');
    const slug = await consumeOAuthState('jira_oauth_state', state);

    expect(slug).toBe('acme');
  });

  it('is single-use: a second attempt with the same state fails once the cookie is consumed', async () => {
    const state = await beginOAuthState('jira_oauth_state', 'acme');
    await consumeOAuthState('jira_oauth_state', state);

    await expect(consumeOAuthState('jira_oauth_state', state)).rejects.toThrow();
  });

  it('rejects a state with no matching cookie — a different browser cannot complete someone else\'s attempt', async () => {
    const state = await beginOAuthState('jira_oauth_state', 'acme');
    store.delete('jira_oauth_state'); // simulates a different browser: the attacker's state, no cookie in the victim's browser

    await expect(consumeOAuthState('jira_oauth_state', state)).rejects.toThrow();
  });

  it('rejects a forged state whose nonce does not match the real cookie', async () => {
    await beginOAuthState('jira_oauth_state', 'victim-org'); // sets the real cookie in the victim's browser
    const forged = Buffer.from(JSON.stringify({ slug: 'victim-org', nonce: 'guessed-nonce' })).toString(
      'base64url',
    );

    await expect(consumeOAuthState('jira_oauth_state', forged)).rejects.toThrow();
  });

  it('rejects a missing state', async () => {
    await expect(consumeOAuthState('jira_oauth_state', null)).rejects.toThrow();
  });

  it('rejects a malformed state', async () => {
    await beginOAuthState('jira_oauth_state', 'acme');

    await expect(consumeOAuthState('jira_oauth_state', 'not-a-valid-encoded-payload')).rejects.toThrow();
  });

  it('keeps the two providers\' cookies isolated from each other', async () => {
    const jiraState = await beginOAuthState('jira_oauth_state', 'acme');

    await expect(consumeOAuthState('github_oauth_state', jiraState)).rejects.toThrow();
  });
});
