import { connectKnowledgeConnector } from '@pulseos/application';
import { isIntegrationProvider } from '@pulseos/domain';
import { validationError } from '@pulseos/shared';
import { NextResponse } from 'next/server';

import { withErrorHandling } from '@/server/api-error';
import { getServiceDeps } from '@/server/deps';
import { requireTenantContext } from '@/server/request-context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteParams {
  params: Promise<{ slug: string }>;
}

const KNOWLEDGE_PROVIDERS = new Set(['CONFLUENCE', 'SLACK']);

/** Connects a Confluence or Slack account (§79, Milestone 18) — scope (space/channel) selection happens on the first sync, not here. */
export const POST = withErrorHandling(async (request: Request, { params }: RouteParams) => {
  const { slug } = await params;
  const { ctx } = await requireTenantContext(slug);

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const provider = body?.['provider'];
  const baseUrl = body?.['baseUrl'];
  const mock = body?.['mock'];

  if (!isIntegrationProvider(provider) || !KNOWLEDGE_PROVIDERS.has(provider)) {
    throw validationError(`${String(provider)} is not a supported knowledge/communication provider`, {
      code: 'knowledge.provider_invalid',
    });
  }
  if (typeof baseUrl !== 'string' || baseUrl.length === 0) {
    throw validationError('baseUrl is required', { code: 'knowledge.base_url_required' });
  }
  if (mock !== undefined && typeof mock !== 'boolean') {
    throw validationError('mock must be a boolean', { code: 'knowledge.mock_invalid' });
  }

  const account = await connectKnowledgeConnector(getServiceDeps(), ctx, { provider, baseUrl, mock });

  return NextResponse.json({ account }, { status: 201 });
});
