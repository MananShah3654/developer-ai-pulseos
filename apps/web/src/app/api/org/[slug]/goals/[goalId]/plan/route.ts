import { proposeGoalPlan } from '@pulseos/ai';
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

/** Proposes (or re-proposes, superseding the previous version) a `TaskPlan` for a goal — AI-triggered, §75. */
export const POST = withErrorHandling(async (_request: Request, { params }: RouteParams) => {
  const { slug, goalId } = await params;
  const { ctx } = await requireTenantContext(slug);
  await enforceRateLimit(ctx, 'AI_ACTION');

  const result = await proposeGoalPlan(getServiceDeps(), ctx, goalId);

  return NextResponse.json(
    {
      agentRunId: result.agentRun.id,
      plan: result.plan,
      duplicates: result.duplicates,
    },
    { status: 201 },
  );
});
