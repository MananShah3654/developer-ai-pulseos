import { traceGoal } from '@pulseos/application';
import { NextResponse } from 'next/server';

import { withErrorHandling } from '@/server/api-error';
import { getServiceDeps } from '@/server/deps';
import { requireTenantContext } from '@/server/request-context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteParams {
  params: Promise<{ slug: string; goalId: string }>;
}

/** One goal traced end to end — request → agent runs → approvals → audit → coding runs → escalations (§81, Milestone 20). Real correlation-id walk, not a new observability backend. */
export const GET = withErrorHandling(async (_request: Request, { params }: RouteParams) => {
  const { slug, goalId } = await params;
  const { ctx } = await requireTenantContext(slug);

  const trace = await traceGoal(getServiceDeps(), ctx, goalId);

  return NextResponse.json({ trace });
});
