import { suggestTestScenarios } from '@pulseos/ai';
import { NextResponse } from 'next/server';

import { withErrorHandling } from '@/server/api-error';
import { getServiceDeps } from '@/server/deps';
import { enforceRateLimit } from '@/server/rate-limit';
import { requireTenantContext } from '@/server/request-context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteParams {
  params: Promise<{ slug: string; workItemId: string }>;
}

/** AI-suggested test scenarios (§35) — read-only, `ai.query`-gated, writes nothing. */
export const POST = withErrorHandling(async (_request: Request, { params }: RouteParams) => {
  const { slug, workItemId } = await params;
  const { ctx } = await requireTenantContext(slug);
  await enforceRateLimit(ctx, 'AI_ACTION');

  const result = await suggestTestScenarios(getServiceDeps(), ctx, workItemId);

  return NextResponse.json({
    agentRunId: result.agentRun.id,
    scenarios: result.scenarios.scenarios,
  });
});
