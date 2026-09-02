import { getGoal } from '@pulseos/application';
import { NextResponse } from 'next/server';

import { withErrorHandling } from '@/server/api-error';
import { getServiceDeps } from '@/server/deps';
import { requireTenantContext } from '@/server/request-context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteParams {
  params: Promise<{ slug: string; goalId: string }>;
}

export const GET = withErrorHandling(async (_request: Request, { params }: RouteParams) => {
  const { slug, goalId } = await params;
  const { ctx } = await requireTenantContext(slug);

  const goal = await getGoal(getServiceDeps(), ctx, goalId);

  return NextResponse.json(goal);
});
