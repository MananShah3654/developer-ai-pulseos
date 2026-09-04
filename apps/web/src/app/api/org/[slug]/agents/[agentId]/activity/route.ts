import { listAgentActivity } from '@pulseos/application';
import { NextResponse } from 'next/server';

import { withErrorHandling } from '@/server/api-error';
import { getServiceDeps } from '@/server/deps';
import { requireTenantContext } from '@/server/request-context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteParams {
  params: Promise<{ slug: string; agentId: string }>;
}

/** An AI employee's current runs and history (§80, Milestone 19) — durable AgentJobs (§76) and coding runs (§77) filtered to this one employee. */
export const GET = withErrorHandling(async (_request: Request, { params }: RouteParams) => {
  const { slug, agentId } = await params;
  const { ctx } = await requireTenantContext(slug);

  const activity = await listAgentActivity(getServiceDeps(), ctx, agentId);

  return NextResponse.json(activity);
});
