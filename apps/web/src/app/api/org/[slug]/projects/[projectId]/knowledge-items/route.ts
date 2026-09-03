import { listKnowledgeItemsForProject } from '@pulseos/application';
import { NextResponse } from 'next/server';

import { withErrorHandling } from '@/server/api-error';
import { getServiceDeps } from '@/server/deps';
import { requireTenantContext } from '@/server/request-context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteParams {
  params: Promise<{ slug: string; projectId: string }>;
}

/** Ingested Confluence pages / Slack messages for this project — evidence for Developer Focus and Company AI Search (§79). */
export const GET = withErrorHandling(async (_request: Request, { params }: RouteParams) => {
  const { slug, projectId } = await params;
  const { ctx } = await requireTenantContext(slug);

  const items = await listKnowledgeItemsForProject(getServiceDeps(), ctx, projectId);

  return NextResponse.json({ knowledgeItems: items });
});
