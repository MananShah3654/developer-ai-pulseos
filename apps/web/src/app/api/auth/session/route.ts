import { createSessionCookie, sessionCookieOptions, SESSION_COOKIE_NAME } from '@pulseos/auth';
import { ensureUserForIdentity } from '@pulseos/application';
import { validationError } from '@pulseos/shared';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

import { getServiceDeps } from '@/server/deps';
import { withErrorHandling } from '@/server/api-error';
import { getIdentity } from '@/server/request-context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Exchanges a Firebase ID token for a session cookie (§8).
 *
 * This is the ONLY place an ID token is accepted from the browser. Everything
 * else authenticates from the httpOnly cookie this sets, which JavaScript
 * cannot read.
 */
export const POST = withErrorHandling(async (request: Request) => {
  const body: unknown = await request.json().catch(() => null);
  const idToken = (body as { idToken?: unknown } | null)?.idToken;

  if (typeof idToken !== 'string' || idToken.length === 0) {
    throw validationError('Request body must contain an idToken string', {
      code: 'session.id_token_missing',
    });
  }

  const { cookie, identity } = await createSessionCookie(idToken);

  // First sign-in creates the user record. Doing it here means every
  // authenticated request downstream can assume the record exists.
  const user = await ensureUserForIdentity(getServiceDeps(), identity);

  const options = sessionCookieOptions();
  (await cookies()).set(options.name, cookie, options);

  return NextResponse.json({ userId: user.id, email: user.email, displayName: user.displayName });
});

/** Signs out by clearing the cookie. */
export const DELETE = withErrorHandling(async () => {
  (await cookies()).delete(SESSION_COOKIE_NAME);

  return NextResponse.json({ signedOut: true });
});

/** Reports whether the caller currently holds a valid session. */
export const GET = withErrorHandling(async () => {
  const identity = await getIdentity();

  return NextResponse.json(
    identity === null
      ? { authenticated: false }
      : { authenticated: true, email: identity.email, displayName: identity.displayName },
  );
});
