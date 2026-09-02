import { askAi } from '@pulseos/ai';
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

export const POST = withErrorHandling(async (request: Request, { params }: RouteParams) => {
  const { slug } = await params;
  const { ctx } = await requireTenantContext(slug);
  await enforceRateLimit(ctx, 'AI_ACTION');

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const question = body?.['question'];

  if (typeof question !== 'string' || question.trim().length === 0) {
    throw validationError('Request body must contain a non-empty question string', {
      code: 'ai.question_missing',
      userMessage: 'Type a question first.',
    });
  }

  const run = await askAi(getServiceDeps(), ctx, { question });

  return NextResponse.json({
    agentRunId: run.id,
    answer: run.result,
    status: run.status,
    steps: run.steps.map((step) => ({ step: step.step, summary: step.summary })),
    actions: run.actions.map((action) => ({ toolName: action.toolName, result: action.result })),
  });
});
