import { saveJiraConnection } from '@pulseos/application';
import { exchangeJiraAuthorizationCode, fetchJiraAccessibleResources } from '@pulseos/integrations-jira';
import { externalProviderError, validationError } from '@pulseos/shared';
import { NextResponse } from 'next/server';

import { withErrorHandling } from '@/server/api-error';
import { getServiceDeps } from '@/server/deps';
import { requireTenantContext } from '@/server/request-context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * The Atlassian OAuth app's one fixed callback URL (§26) — registered once,
 * not per organization; see `connect/route.ts`'s doc comment for why.
 * `state` (round-tripped from there) carries the org slug; the caller's own
 * session still has to belong to that org with `jira.write` for
 * `saveJiraConnection` to succeed, so a guessed or replayed `state` alone
 * grants nothing — same reasoning as the GitHub App install callback.
 *
 * Real code, unverified live until a team actually completes this round
 * trip — see `jira-cloud-service.ts`'s doc comment for the same caveat.
 * `deps.secrets.set(...)` below will throw with `EnvSecretStore`, which
 * refuses writes by design (§53) — a Secret-Manager-backed store
 * (Milestone 12) is required before this can actually persist a token.
 */
export const GET = withErrorHandling(async (request: Request) => {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const slug = url.searchParams.get('state');

  if (code === null || slug === null || slug.length === 0) {
    throw validationError('Invalid Jira OAuth callback', {
      code: 'jira.callback_invalid',
      userMessage: 'The Jira connection could not be completed. Try connecting again.',
    });
  }

  const { ctx } = await requireTenantContext(slug);
  const deps = getServiceDeps();

  const clientId = process.env['JIRA_CLIENT_ID'];
  const clientSecret = process.env['JIRA_CLIENT_SECRET'];

  if (clientId === undefined || clientSecret === undefined || clientSecret.length === 0) {
    throw externalProviderError('Jira OAuth is not configured', {
      code: 'jira.oauth_not_configured',
    });
  }

  const redirectUri = new URL('/api/jira/callback', url.origin).toString();
  const tokenResult = await exchangeJiraAuthorizationCode({
    clientId,
    clientSecret,
    code,
    redirectUri,
  });
  const resources = await fetchJiraAccessibleResources(tokenResult.accessToken);
  const [site] = resources;

  if (site === undefined) {
    throw externalProviderError('Jira returned no accessible site for this account', {
      code: 'jira.no_accessible_site',
    });
  }

  const accessTokenRef = `jira/${ctx.organizationId}/access_token`;
  const refreshTokenRef =
    tokenResult.refreshToken === null ? null : `jira/${ctx.organizationId}/refresh_token`;

  await deps.secrets.set(accessTokenRef, tokenResult.accessToken);
  if (refreshTokenRef !== null && tokenResult.refreshToken !== null) {
    await deps.secrets.set(refreshTokenRef, tokenResult.refreshToken);
  }

  await saveJiraConnection(deps, ctx, {
    baseUrl: site.url,
    cloudId: site.id,
    accessTokenRef,
    refreshTokenRef,
    tokenExpiresAt: new Date(Date.now() + tokenResult.expiresInSeconds * 1000),
    scopes: site.scopes,
    connectedByUserId: ctx.userId,
  });

  return NextResponse.redirect(new URL(`/org/${slug}/integrations`, url.origin));
});
