import { createGoalForContext, listGoals } from '@pulseos/application';
import { isGoalStatus } from '@pulseos/domain';
import { validationError } from '@pulseos/shared';
import { NextResponse } from 'next/server';

import { withErrorHandling } from '@/server/api-error';
import { getServiceDeps } from '@/server/deps';
import { enforceRateLimit } from '@/server/rate-limit';
import { requireTenantContext } from '@/server/request-context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteParams {
  params: Promise<{ slug: string }>;
}

/** Goals (§75, Milestone 14) — `goal.read`-gated. */
export const GET = withErrorHandling(async (request: Request, { params }: RouteParams) => {
  const { slug } = await params;
  const { ctx } = await requireTenantContext(slug);

  const url = new URL(request.url);
  const status = url.searchParams.get('status');

  if (status !== null && !isGoalStatus(status)) {
    throw validationError(`Invalid status: ${JSON.stringify(status)}`, { code: 'goal.status_invalid' });
  }

  const goals = await listGoals(getServiceDeps(), ctx, status ?? undefined);

  return NextResponse.json({ goals });
});

/** Creates a goal in `DRAFT` — `goal.manage`-gated. */
export const POST = withErrorHandling(async (request: Request, { params }: RouteParams) => {
  const { slug } = await params;
  const { ctx } = await requireTenantContext(slug);
  await enforceRateLimit(ctx, 'WRITE');

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const title = body?.['title'];
  const desiredOutcome = body?.['desiredOutcome'];

  if (typeof title !== 'string' || typeof desiredOutcome !== 'string') {
    throw validationError('Request body must contain title and desiredOutcome strings', {
      code: 'goal.fields_missing',
      userMessage: 'Describe the goal and its desired outcome.',
    });
  }

  const criteria = Array.isArray(body?.['verificationCriteria'])
    ? (body['verificationCriteria'] as unknown[])
        .filter((entry): entry is string => typeof entry === 'string')
        .map((text, index) => ({ id: `c${index + 1}`, text }))
    : undefined;

  const goal = await createGoalForContext(getServiceDeps(), ctx, {
    title,
    desiredOutcome,
    projectId: typeof body?.['projectId'] === 'string' ? (body['projectId'] as string) : null,
    constraints: Array.isArray(body?.['constraints']) ? (body['constraints'] as string[]) : undefined,
    deadline: typeof body?.['deadline'] === 'string' ? new Date(body['deadline'] as string) : undefined,
    verificationCriteria: criteria,
  });

  return NextResponse.json(goal, { status: 201 });
});
