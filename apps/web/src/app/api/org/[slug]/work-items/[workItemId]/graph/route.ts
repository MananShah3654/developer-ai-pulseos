import { traverseWorkGraph } from '@pulseos/application';
import { NextResponse } from 'next/server';

import { withErrorHandling } from '@/server/api-error';
import { getServiceDeps } from '@/server/deps';
import { requireTenantContext } from '@/server/request-context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteParams {
  params: Promise<{ slug: string; workItemId: string }>;
}

/**
 * This work item's provenance-graph neighborhood — decision → requirement
 * → assignee → PR/coding run → QA/test → outcome, each edge carrying its
 * own provenance and confidence (§78, Milestone 17). `?depth=` (1-5,
 * default 2) and `?direction=OUT|IN|BOTH` (default BOTH) tune the walk.
 */
export const GET = withErrorHandling(async (request: Request, { params }: RouteParams) => {
  const { slug, workItemId } = await params;
  const { ctx } = await requireTenantContext(slug);

  const url = new URL(request.url);
  const depthParam = url.searchParams.get('depth');
  const directionParam = url.searchParams.get('direction');
  const direction = directionParam === 'OUT' || directionParam === 'IN' ? directionParam : 'BOTH';

  const neighbors = await traverseWorkGraph(getServiceDeps(), ctx, {
    nodeType: 'WORK_ITEM',
    nodeId: workItemId,
    direction,
    maxDepth: depthParam === null ? undefined : Number(depthParam),
  });

  return NextResponse.json({ neighbors });
});
