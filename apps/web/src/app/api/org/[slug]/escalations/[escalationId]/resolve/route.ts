import { resolveEscalationForContext } from '@pulseos/application';
import { NextResponse } from 'next/server';

import { withErrorHandling } from '@/server/api-error';
import { getServiceDeps } from '@/server/deps';
import { enforceRateLimit } from '@/server/rate-limit';
import { requireTenantContext } from '@/server/request-context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteParams {
  params: Promise<{ slug: string; escalationId: string }>;
}

export const POST = withErrorHandling(async (_request: Request, { params }: RouteParams) => {
  const { slug, escalationId } = await params;
  const { ctx } = await requireTenantContext(slug);
  await enforceRateLimit(ctx, 'WRITE');

  const escalation = await resolveEscalationForContext(getServiceDeps(), ctx, escalationId);

  return NextResponse.json(escalation);
});
