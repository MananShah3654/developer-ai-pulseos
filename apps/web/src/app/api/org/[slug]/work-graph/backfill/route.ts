import { backfillWorkRelationsForOrganization } from '@pulseos/application';
import { NextResponse } from 'next/server';

import { withErrorHandling } from '@/server/api-error';
import { getServiceDeps } from '@/server/deps';
import { requireTenantContext } from '@/server/request-context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteParams {
  params: Promise<{ slug: string }>;
}

/** Derives every backfillable `WorkRelation` from already-persisted state (§78, Milestone 17). Idempotent — safe to call repeatedly. `project.manage`-gated. */
export const POST = withErrorHandling(async (_request: Request, { params }: RouteParams) => {
  const { slug } = await params;
  const { ctx } = await requireTenantContext(slug);

  const result = await backfillWorkRelationsForOrganization(getServiceDeps(), ctx);

  return NextResponse.json(result);
});
