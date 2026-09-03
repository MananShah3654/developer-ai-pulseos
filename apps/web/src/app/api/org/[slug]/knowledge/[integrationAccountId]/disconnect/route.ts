import { disconnectKnowledgeConnector } from '@pulseos/application';
import { NextResponse } from 'next/server';

import { withErrorHandling } from '@/server/api-error';
import { getServiceDeps } from '@/server/deps';
import { requireTenantContext } from '@/server/request-context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteParams {
  params: Promise<{ slug: string; integrationAccountId: string }>;
}

/** Clears tokens and stops syncing; already-ingested `KnowledgeItem`s and their evidence links are kept (§79). */
export const POST = withErrorHandling(async (_request: Request, { params }: RouteParams) => {
  const { slug, integrationAccountId } = await params;
  const { ctx } = await requireTenantContext(slug);

  const account = await disconnectKnowledgeConnector(getServiceDeps(), ctx, integrationAccountId);

  return NextResponse.json({ account });
});
