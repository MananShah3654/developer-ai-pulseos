import { changeMemberRole, suspendMember } from '@pulseos/application';
import { isRole } from '@pulseos/domain';
import { validationError } from '@pulseos/shared';
import { NextResponse } from 'next/server';

import { withErrorHandling } from '@/server/api-error';
import { getServiceDeps } from '@/server/deps';
import { requireTenantContext } from '@/server/request-context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteParams {
  params: Promise<{ slug: string; membershipId: string }>;
}

/** Changes a member's role. Requires members.manage. */
export const PATCH = withErrorHandling(async (request: Request, { params }: RouteParams) => {
  const { slug, membershipId } = await params;
  const { ctx } = await requireTenantContext(slug);

  const body: unknown = await request.json().catch(() => null);
  const role = (body as { role?: unknown } | null)?.role;

  if (!isRole(role)) {
    throw validationError(`Invalid role: ${JSON.stringify(role)}`, {
      code: 'membership.role_invalid',
      userMessage: 'Choose a valid role.',
    });
  }

  const membership = await changeMemberRole(getServiceDeps(), ctx, membershipId, role);

  return NextResponse.json({ id: membership.id, role: membership.role });
});

/** Suspends a member. Requires members.manage. */
export const DELETE = withErrorHandling(async (_request: Request, { params }: RouteParams) => {
  const { slug, membershipId } = await params;
  const { ctx } = await requireTenantContext(slug);

  const membership = await suspendMember(getServiceDeps(), ctx, membershipId);

  return NextResponse.json({ id: membership.id, status: membership.status });
});
