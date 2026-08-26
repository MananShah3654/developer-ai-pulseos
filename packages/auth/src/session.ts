import { authenticationError } from '@pulseos/shared';

import { getFirebaseAuth } from './firebase-app';

/**
 * Session handling (§8, §52).
 *
 * The browser signs in with Firebase and receives an ID token. That token is
 * exchanged **once**, server-side, for an httpOnly session cookie; the ID
 * token itself is never stored anywhere the browser can read it back, and the
 * session cookie is never readable by JavaScript.
 *
 * Every subsequent request is authenticated by verifying that cookie on the
 * server. Nothing about the caller's identity is ever taken from the request
 * body, a header the client controls, or a query parameter.
 */

export const SESSION_COOKIE_NAME = 'pulseos_session';

/** Firebase caps session cookies at 14 days. */
export const SESSION_DURATION_MS = 5 * 24 * 60 * 60 * 1000;

/**
 * An ID token older than this is refused when minting a session.
 *
 * Firebase recommends it: exchanging a stale token would let a token captured
 * earlier be upgraded into a long-lived session.
 */
const MAX_ID_TOKEN_AGE_MS = 5 * 60 * 1000;

export interface VerifiedIdentity {
  readonly authUid: string;
  readonly email: string;
  readonly emailVerified: boolean;
  readonly displayName: string | null;
  readonly photoUrl: string | null;
}

export interface SessionCookieOptions {
  readonly name: string;
  readonly httpOnly: true;
  readonly secure: boolean;
  readonly sameSite: 'lax';
  readonly path: '/';
  readonly maxAge: number;
}

export function sessionCookieOptions(maxAgeMs = SESSION_DURATION_MS): SessionCookieOptions {
  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    // Allowed to be false only for local http development.
    secure: process.env.NODE_ENV === 'production',
    // 'lax' still sends the cookie on top-level navigation, which invitation
    // links need, while blocking cross-site form posts.
    sameSite: 'lax',
    path: '/',
    maxAge: Math.floor(maxAgeMs / 1000),
  };
}

function toIdentity(claims: {
  uid?: string;
  sub?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
}): VerifiedIdentity {
  const authUid = claims.uid ?? claims.sub;

  if (authUid === undefined || claims.email === undefined) {
    throw authenticationError('Firebase token carries no uid or email', {
      code: 'session.token_incomplete',
    });
  }

  return {
    authUid,
    email: claims.email.trim().toLowerCase(),
    emailVerified: claims.email_verified === true,
    displayName: claims.name ?? null,
    photoUrl: claims.picture ?? null,
  };
}

/**
 * Exchanges a freshly minted Firebase ID token for a session cookie.
 *
 * The ID token is verified with revocation checking before the exchange, so a
 * token belonging to a disabled or signed-out account cannot be upgraded into
 * a session.
 */
export async function createSessionCookie(
  idToken: string,
  maxAgeMs = SESSION_DURATION_MS,
): Promise<{ cookie: string; identity: VerifiedIdentity }> {
  const auth = getFirebaseAuth();

  let decoded;
  try {
    decoded = await auth.verifyIdToken(idToken, true);
  } catch (cause) {
    throw authenticationError('Firebase ID token could not be verified', {
      code: 'session.id_token_invalid',
      cause,
    });
  }

  const authenticatedAtMs = decoded.auth_time * 1000;

  if (Date.now() - authenticatedAtMs > MAX_ID_TOKEN_AGE_MS) {
    throw authenticationError('Firebase ID token is too old to exchange for a session', {
      code: 'session.id_token_stale',
      userMessage: 'Please sign in again.',
    });
  }

  try {
    const cookie = await auth.createSessionCookie(idToken, { expiresIn: maxAgeMs });
    return { cookie, identity: toIdentity(decoded) };
  } catch (cause) {
    throw authenticationError('Failed to create a session cookie', {
      code: 'session.creation_failed',
      cause,
    });
  }
}

/**
 * Verifies a session cookie on every authenticated request.
 *
 * `checkRevoked` costs a lookup but means a revoked session stops working
 * immediately rather than at expiry — required for "sign out everywhere" and
 * for disabling a compromised account.
 */
export async function verifySessionCookie(cookie: string): Promise<VerifiedIdentity> {
  if (cookie.trim().length === 0) {
    throw authenticationError('No session cookie present', { code: 'session.missing' });
  }

  try {
    const decoded = await getFirebaseAuth().verifySessionCookie(cookie, true);
    return toIdentity(decoded);
  } catch (cause) {
    throw authenticationError('Session cookie could not be verified', {
      code: 'session.invalid',
      cause,
    });
  }
}

/** Revokes every refresh token for the account, invalidating all sessions. */
export async function revokeAllSessions(authUid: string): Promise<void> {
  await getFirebaseAuth().revokeRefreshTokens(authUid);
}
