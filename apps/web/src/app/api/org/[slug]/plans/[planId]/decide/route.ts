import { decideTaskPlanForContext } from '@pulseos/application';
import { validationError } from '@pulseos/shared';
import { NextResponse } from 'next/server';

import { withErrorHandling } from '@/server/api-error';
import { getServiceDeps } from '@/server/deps';
import { enforceRateLimit } from '@/server/rate-limit';
import { requireTenantContext } from '@/server/request-context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteParams {
  params: Promise<{ slug: string; planId: string }>;
}

/**
 * The plan-level human approval gate (§75). Approving creates one real
 * internal `WorkItem` per task immediately — idempotent by construction:
 * `decideTaskPlanForContext` refuses a plan that is not `PROPOSED`, so a
 * retried request cannot double-create work items.
 */
export const POST = withErrorHandling(async (request: Request, { params }: RouteParams) => {
  const { slug, planId } = await params;
  const { ctx } = await requireTenantContext(slug);
  await enforceRateLimit(ctx, 'AI_ACTION');

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const decision = body?.['decision'];
  const humanEdits = body?.['humanEdits'];

  if (decision !== 'APPROVED' && decision !== 'REJECTED') {
    throw validationError('Request body must contain decision: "APPROVED" | "REJECTED"', {
      code: 'task_plan.decision_invalid',
      userMessage: 'Choose approve or reject.',
    });
  }

  const plan = await decideTaskPlanForContext(
    getServiceDeps(),
    ctx,
    planId,
    decision,
    typeof humanEdits === 'string' ? humanEdits : null,
  );

  return NextResponse.json(plan);
});
