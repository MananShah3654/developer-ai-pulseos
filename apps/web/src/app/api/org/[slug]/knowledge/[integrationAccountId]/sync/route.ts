import { syncKnowledgeScope } from '@pulseos/application';
import { getConfluenceService } from '@pulseos/integrations-confluence';
import { getSlackService } from '@pulseos/integrations-slack';
import { validationError } from '@pulseos/shared';
import { NextResponse } from 'next/server';

import { withErrorHandling } from '@/server/api-error';
import { getServiceDeps } from '@/server/deps';
import { enforceRateLimit } from '@/server/rate-limit';
import { requireTenantContext } from '@/server/request-context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteParams {
  params: Promise<{ slug: string; integrationAccountId: string }>;
}

/** Syncs one explicit scope (a Confluence space key or Slack channel id) into a project — never a whole tenant (§79). */
export const POST = withErrorHandling(async (request: Request, { params }: RouteParams) => {
  const { slug, integrationAccountId } = await params;
  const { ctx } = await requireTenantContext(slug);
  await enforceRateLimit(ctx, 'AI_ACTION');

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const projectId = body?.['projectId'];
  const scopeKey = body?.['scopeKey'];

  if (typeof projectId !== 'string' || typeof scopeKey !== 'string') {
    throw validationError('projectId and scopeKey are required', { code: 'knowledge.sync_invalid' });
  }

  const deps = getServiceDeps();
  const account = await deps.integrations.integrationAccounts.findById(ctx, integrationAccountId);

  const confluenceConfig =
    process.env['CONFLUENCE_EMAIL'] !== undefined && process.env['CONFLUENCE_API_TOKEN'] !== undefined
      ? { email: process.env['CONFLUENCE_EMAIL'], apiToken: process.env['CONFLUENCE_API_TOKEN'] }
      : null;
  const slackConfig =
    process.env['SLACK_BOT_TOKEN'] !== undefined ? { botToken: process.env['SLACK_BOT_TOKEN'] } : null;

  const client =
    account?.provider === 'SLACK'
      ? getSlackService(account, slackConfig)
      : getConfluenceService(account, confluenceConfig);

  const result = await syncKnowledgeScope(deps, ctx, client, {
    integrationAccountId,
    projectId,
    scopeKey,
  });

  return NextResponse.json(result);
});
