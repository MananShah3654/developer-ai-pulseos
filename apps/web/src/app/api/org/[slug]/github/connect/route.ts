import { connectGitHubMock, disconnectGitHub } from '@pulseos/application';
import { buildGitHubAppInstallUrl } from '@pulseos/integrations-github';
import { NextResponse } from 'next/server';

import { withErrorHandling } from '@/server/api-error';
import { getServiceDeps } from '@/server/deps';
import { beginOAuthState, GITHUB_OAUTH_STATE_COOKIE } from '@/server/oauth-state';
import { requireTenantContext } from '@/server/request-context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteParams {
  params: Promise<{ slug: string }>;
}

/**
 * Starts a GitHub connection.
 *
 * No `GITHUB_APP_ID` configured (this environment's default, per
 * `.env.example`) connects the labelled mock adapter immediately. A real App
 * id returns an install URL instead — GitHub Apps have one fixed,
 * globally-configured callback URL (not a per-org one like Jira's OAuth
 * redirect), so `state` carries the org slug across the round trip:
 * `/api/github/callback` (outside `/org/[slug]`, since GitHub always
 * returns to that one fixed URL) reads it back and resolves the org from
 * it — bound to a random nonce cookie (`beginOAuthState`, §52) so a forged
 * or replayed `state` cannot be completed by tricking a different,
 * legitimately-authorized session into finishing someone else's install
 * attempt.
 */
export const POST = withErrorHandling(async (_request: Request, { params }: RouteParams) => {
  const { slug } = await params;
  const { ctx } = await requireTenantContext(slug);
  const deps = getServiceDeps();

  const appId = process.env['GITHUB_APP_ID'];
  const appSlug = process.env['GITHUB_APP_SLUG'];

  if (appId === undefined || appId.length === 0 || appSlug === undefined || appSlug.length === 0) {
    const account = await connectGitHubMock(deps, ctx, ctx.userId);

    return NextResponse.json({ mock: true, status: account.status });
  }

  const state = await beginOAuthState(GITHUB_OAUTH_STATE_COOKIE, slug);
  return NextResponse.json({ mock: false, installUrl: buildGitHubAppInstallUrl(appSlug, state) });
});

/**
 * Disconnects the organization's GitHub connection (soft state change, §28)
 * — keeps tracked repositories and PR history intact, matching this
 * codebase's no-hard-delete pattern. Connecting again afterwards reuses the
 * same account document rather than creating a duplicate (see
 * `connectGitHubMock`/`saveGitHubInstallation`).
 */
export const DELETE = withErrorHandling(async (_request: Request, { params }: RouteParams) => {
  const { slug } = await params;
  const { ctx } = await requireTenantContext(slug);
  const deps = getServiceDeps();

  const account = await disconnectGitHub(deps, ctx);

  return NextResponse.json({ status: account.status });
});
