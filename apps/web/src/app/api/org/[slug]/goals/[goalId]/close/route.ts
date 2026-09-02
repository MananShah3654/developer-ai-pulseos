import { closeGoalForContext } from '@pulseos/application';
import { NextResponse } from 'next/server';

import { withErrorHandling } from '@/server/api-error';
import { getServiceDeps } from '@/server/deps';
import { enforceRateLimit } from '@/server/rate-limit';
import { requireTenantContext } from '@/server/request-context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteParams {
  params: Promise<{ slug: string; goalId: string }>;
}

/** Closes a goal — refuses (409) unless every verification criterion is satisfied (§75). */
export const POST = withErrorHandling(async (_request: Request, { params }: RouteParams) => {
  const { slug, goalId } = await params;
  const { ctx } = await requireTenantContext(slug);
  await enforceRateLimit(ctx, 'WRITE');

  const goal = await closeGoalForContext(getServiceDeps(), ctx, goalId);

  return NextResponse.json(goal);
});
