import { getUsageSummary } from '@pulseos/application';
import { NextResponse } from 'next/server';

import { withErrorHandling } from '@/server/api-error';
import { getServiceDeps } from '@/server/deps';
import { requireTenantContext } from '@/server/request-context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteParams {
  params: Promise<{ slug: string }>;
}

/** Per-organization usage summary (§54, Milestone 12) — read-only, `audit.read`-gated. No billing. */
export const GET = withErrorHandling(async (_request: Request, { params }: RouteParams) => {
  const { slug } = await params;
  const { ctx } = await requireTenantContext(slug);

  const usage = await getUsageSummary(getServiceDeps(), ctx);

  return NextResponse.json(usage);
});
