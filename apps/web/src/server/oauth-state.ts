import 'server-only';

import { randomBytes } from 'node:crypto';

import { validationError } from '@pulseos/shared';
import { cookies } from 'next/headers';

/**
 * CSRF protection for the Jira/GitHub OAuth "connect" round trip (§52).
 *
 * The org slug alone is not a CSRF token — it is public, guessable, and
 * this code used to pass it as `state` on its own. That lets an attacker
 * start their own OAuth authorization, then trick a legitimately-
 * authorized victim (who has `jira.write`/`organization.manage` on their
 * own org) into visiting the callback URL with the attacker's `code`/
 * `installation_id` and `state=<victim-org-slug>`. The victim's own
 * session completes the exchange, silently linking the *attacker's*
 * external account to the *victim's* organization — the "the caller's
 * session still needs permission" argument this code used to make defends
 * against unauthorized access, not this account-linking CSRF, which
 * exploits a legitimately-permissioned victim instead.
 *
 * The fix: bind `state` to a random nonce stored in an httpOnly cookie set
 * the moment the flow starts. Only the browser that actually initiated
 * *this* attempt has that cookie — a `state` value an attacker crafted
 * themselves has no matching cookie in the victim's browser, so a forged
 * or replayed one is rejected before anything is written.
 */

const STATE_COOKIE_MAX_AGE_SECONDS = 600; // 10 minutes — enough to complete a real OAuth round trip, short enough to limit replay.

/** Shared by each provider's connect and callback route, so the two can never drift apart. */
export const JIRA_OAUTH_STATE_COOKIE = 'jira_oauth_state';
export const GITHUB_OAUTH_STATE_COOKIE = 'github_oauth_state';

interface OAuthStatePayload {
  readonly slug: string;
  readonly nonce: string;
}

/** Starts one OAuth attempt: sets the nonce cookie and returns the `state` value to send to the provider. */
export async function beginOAuthState(cookieName: string, slug: string): Promise<string> {
  const nonce = randomBytes(24).toString('base64url');

  (await cookies()).set(cookieName, nonce, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: STATE_COOKIE_MAX_AGE_SECONDS,
  });

  const payload: OAuthStatePayload = { slug, nonce };
  return Buffer.from(JSON.stringify(payload)).toString('base64url');
}

/**
 * Validates a callback's `state` against the cookie `beginOAuthState` set,
 * consuming the cookie (single-use). Returns the org slug on success;
 * throws `VALIDATION_ERROR` on anything else — missing/expired cookie,
 * malformed state, or a nonce that doesn't match.
 */
export async function consumeOAuthState(cookieName: string, state: string | null): Promise<string> {
  const store = await cookies();
  const expectedNonce = store.get(cookieName)?.value;
  store.delete(cookieName);

  if (state === null) {
    throw validationError('Missing OAuth state', {
      code: 'oauth.state_missing',
      userMessage: 'The connection could not be completed. Try connecting again.',
    });
  }

  if (expectedNonce === undefined) {
    throw validationError('Missing or expired OAuth state cookie', {
      code: 'oauth.state_cookie_missing',
      userMessage: 'That connection attempt expired. Try connecting again.',
    });
  }

  let payload: OAuthStatePayload;
  try {
    payload = JSON.parse(Buffer.from(state, 'base64url').toString('utf8')) as OAuthStatePayload;
  } catch {
    throw validationError('Malformed OAuth state', {
      code: 'oauth.state_invalid',
      userMessage: 'The connection could not be completed. Try connecting again.',
    });
  }

  if (typeof payload.slug !== 'string' || payload.slug.length === 0 || typeof payload.nonce !== 'string') {
    throw validationError('Malformed OAuth state', {
      code: 'oauth.state_invalid',
      userMessage: 'The connection could not be completed. Try connecting again.',
    });
  }

  if (payload.nonce !== expectedNonce) {
    throw validationError('OAuth state mismatch', {
      code: 'oauth.state_mismatch',
      userMessage: 'That connection attempt could not be verified. Try connecting again.',
    });
  }

  return payload.slug;
}
