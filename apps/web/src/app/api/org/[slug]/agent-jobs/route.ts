import { listAgentJobs } from '@pulseos/application';
import { NextResponse } from 'next/server';

import { withErrorHandling } from '@/server/api-error';
import { getServiceDeps } from '@/server/deps';
import { requireTenantContext } from '@/server/request-context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteParams {
  params: Promise<{ slug: string }>;
}

/** Durable job state (§76, Milestone 15) — `goal.read`-gated. No dedicated UI surface yet; this exists for the "surface job state in the existing audit/run views" scope note, ahead of Milestone 19's full workforce UI. */
export const GET = withErrorHandling(async (_request: Request, { params }: RouteParams) => {
  const { slug } = await params;
  const { ctx } = await requireTenantContext(slug);

  const jobs = await listAgentJobs(getServiceDeps(), ctx);

  return NextResponse.json({ agentJobs: jobs });
});
