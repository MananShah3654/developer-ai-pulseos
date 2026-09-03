import { getCodingRun } from '@pulseos/application';
import { NextResponse } from 'next/server';

import { withErrorHandling } from '@/server/api-error';
import { getServiceDeps } from '@/server/deps';
import { requireTenantContext } from '@/server/request-context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteParams {
  params: Promise<{ slug: string; codingRunId: string }>;
}

/** One coding run's full evidence chain — steps, changed files, and (once approved) the resulting PR (§77, Milestone 16). */
export const GET = withErrorHandling(async (_request: Request, { params }: RouteParams) => {
  const { slug, codingRunId } = await params;
  const { ctx } = await requireTenantContext(slug);

  const run = await getCodingRun(getServiceDeps(), ctx, codingRunId);

  return NextResponse.json({ codingRun: run });
});
