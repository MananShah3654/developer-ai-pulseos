import { setGoalCriterionSatisfiedForContext } from '@pulseos/application';
import { validationError } from '@pulseos/shared';
import { NextResponse } from 'next/server';

import { withErrorHandling } from '@/server/api-error';
import { getServiceDeps } from '@/server/deps';
import { enforceRateLimit } from '@/server/rate-limit';
import { requireTenantContext } from '@/server/request-context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteParams {
  params: Promise<{ slug: string; goalId: string; criterionId: string }>;
}

/** Marks one verification criterion satisfied or not — a distinct, explicit decision (§75), never inferred from task status. */
export const PATCH = withErrorHandling(async (request: Request, { params }: RouteParams) => {
  const { slug, goalId, criterionId } = await params;
  const { ctx } = await requireTenantContext(slug);
  await enforceRateLimit(ctx, 'WRITE');

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const satisfied = body?.['satisfied'];

  if (typeof satisfied !== 'boolean') {
    throw validationError('Request body must contain a satisfied boolean', {
      code: 'goal.criterion_satisfied_missing',
    });
  }

  const goal = await setGoalCriterionSatisfiedForContext(getServiceDeps(), ctx, goalId, criterionId, satisfied);

  return NextResponse.json(goal);
});
