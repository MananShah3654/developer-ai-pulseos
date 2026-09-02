import { connectJiraMock, disconnectJira } from '@pulseos/application';
import { buildJiraAuthorizeUrl } from '@pulseos/integrations-jira';
import { NextResponse } from 'next/server';

import { withErrorHandling } from '@/server/api-error';
import { getServiceDeps } from '@/server/deps';
import { beginOAuthState, JIRA_OAUTH_STATE_COOKIE } from '@/server/oauth-state';
import { requireTenantContext } from '@/server/request-context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteParams {
  params: Promise<{ slug: string }>;
}

/**
 * Starts a Jira connection.
 *
 * No `JIRA_CLIENT_ID` configured (this environment's default, per
 * `.env.example`) connects the labelled mock adapter immediately — no OAuth
 * round trip to fake. A real client id returns an authorize URL instead.
 *
 * The callback is one fixed URL (`/api/jira/callback`, registered once in
 * the Atlassian app), not a per-org one — Atlassian requires exact,
 * pre-registered callback URLs with no wildcards, so a per-org callback
 * would mean registering a new URL by hand for every team that wants to
 * connect their own Jira, which isn't real self-service. `state` carries
 * the org slug across the round trip instead — same pattern as the GitHub
 * App install flow (`github/connect/route.ts`) — bound to a random nonce
 * cookie (`beginOAuthState`, §52) so a forged or replayed `state` cannot be
 * completed by tricking a different, legitimately-authorized session into
 * finishing someone else's OAuth attempt.
 */
export const POST = withErrorHandling(async (request: Request, { params }: RouteParams) => {
  const { slug } = await params;
  const { ctx } = await requireTenantContext(slug);
  const deps = getServiceDeps();

  const clientId = process.env['JIRA_CLIENT_ID'];

  if (clientId === undefined || clientId.length === 0) {
    const account = await connectJiraMock(deps, ctx, ctx.userId);

    return NextResponse.json({
      mock: true,
      status: account.status,
      baseUrl: account.baseUrl,
    });
  }

  const redirectUri = new URL('/api/jira/callback', request.url).toString();
  const state = await beginOAuthState(JIRA_OAUTH_STATE_COOKIE, slug);
  const authorizeUrl = buildJiraAuthorizeUrl({ clientId, redirectUri, state });

  return NextResponse.json({ mock: false, authorizeUrl });
});

/**
 * Disconnects the organization's Jira connection (soft state change, §26) —
 * clears the stored token refs but keeps project mappings and history
 * intact, matching this codebase's no-hard-delete pattern. Connecting again
 * afterwards reuses the same account document rather than creating a
 * duplicate (see `connectJiraMock`/`saveJiraConnection`).
 */
export const DELETE = withErrorHandling(async (_request: Request, { params }: RouteParams) => {
  const { slug } = await params;
  const { ctx } = await requireTenantContext(slug);
  const deps = getServiceDeps();

  const account = await disconnectJira(deps, ctx);

  return NextResponse.json({ status: account.status });
});
