import { saveGitHubInstallation } from '@pulseos/application';
import { validationError } from '@pulseos/shared';
import { NextResponse } from 'next/server';

import { withErrorHandling } from '@/server/api-error';
import { getServiceDeps } from '@/server/deps';
import { consumeOAuthState, GITHUB_OAUTH_STATE_COOKIE } from '@/server/oauth-state';
import { requireTenantContext } from '@/server/request-context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * The GitHub App's one fixed "Setup URL" (§28) — configured once in the
 * App's own settings, not per-organization. `state` (round-tripped from
 * `connect/route.ts`) carries the org slug and is verified against the
 * nonce cookie `beginOAuthState` set (`consumeOAuthState`, §52) before
 * anything is trusted — the caller's own session also has to belong to
 * that org with `organization.manage` for `saveGitHubInstallation` to
 * succeed, but that alone does not stop a different session from being
 * tricked into completing someone else's install attempt, which the
 * state/nonce check does.
 *
 * Real code, unverified live — see `app-auth.ts`'s doc comment.
 */
export const GET = withErrorHandling(async (request: Request) => {
  const url = new URL(request.url);
  const installationId = url.searchParams.get('installation_id');
  const state = url.searchParams.get('state');

  if (installationId === null) {
    throw validationError('Invalid GitHub App installation callback', {
      code: 'github.callback_invalid',
      userMessage: 'The GitHub connection could not be completed. Try connecting again.',
    });
  }

  const slug = await consumeOAuthState(GITHUB_OAUTH_STATE_COOKIE, state);
  const { ctx } = await requireTenantContext(slug);
  const deps = getServiceDeps();

  await saveGitHubInstallation(deps, ctx, { installationId, connectedByUserId: ctx.userId });

  return NextResponse.redirect(new URL(`/org/${slug}/integrations`, url.origin));
});
