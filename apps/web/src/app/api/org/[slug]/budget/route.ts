import { getOrganizationBudget, setOrganizationBudgetForContext } from '@pulseos/application';
import { validationError } from '@pulseos/shared';
import { NextResponse } from 'next/server';

import { withErrorHandling } from '@/server/api-error';
import { getServiceDeps } from '@/server/deps';
import { requireTenantContext } from '@/server/request-context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteParams {
  params: Promise<{ slug: string }>;
}

/** The organization-level request budget (§81, Milestone 20) — `organization.read`-gated. */
export const GET = withErrorHandling(async (_request: Request, { params }: RouteParams) => {
  const { slug } = await params;
  const { ctx } = await requireTenantContext(slug);

  const budget = await getOrganizationBudget(getServiceDeps(), ctx);

  return NextResponse.json({ budget });
});

/** Sets (or clears, with `null`) the organization's monthly request cap — `organization.manage`-gated. */
export const PUT = withErrorHandling(async (request: Request, { params }: RouteParams) => {
  const { slug } = await params;
  const { ctx } = await requireTenantContext(slug);

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const maxRequestsPerMonth = body?.['maxRequestsPerMonth'];

  if (maxRequestsPerMonth !== null && typeof maxRequestsPerMonth !== 'number') {
    throw validationError('maxRequestsPerMonth must be a number or null', {
      code: 'organization_budget.value_invalid',
    });
  }

  const budget = await setOrganizationBudgetForContext(getServiceDeps(), ctx, maxRequestsPerMonth);

  return NextResponse.json({ budget });
});
