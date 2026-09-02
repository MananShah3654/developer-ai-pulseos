import { listTaskPlans } from '@pulseos/application';
import { NextResponse } from 'next/server';

import { withErrorHandling } from '@/server/api-error';
import { getServiceDeps } from '@/server/deps';
import { requireTenantContext } from '@/server/request-context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteParams {
  params: Promise<{ slug: string; goalId: string }>;
}

/** Every version of a goal's plan, most recent first — earlier versions stay visible once `SUPERSEDED`, never deleted. */
export const GET = withErrorHandling(async (_request: Request, { params }: RouteParams) => {
  const { slug, goalId } = await params;
  const { ctx } = await requireTenantContext(slug);

  const plans = await listTaskPlans(getServiceDeps(), ctx, goalId);

  return NextResponse.json({ taskPlans: plans });
});
