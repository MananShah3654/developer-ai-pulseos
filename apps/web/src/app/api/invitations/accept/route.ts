import { acceptInvitationWithToken } from '@pulseos/application';
import { validationError } from '@pulseos/shared';
import { NextResponse } from 'next/server';

import { withErrorHandling } from '@/server/api-error';
import { getServiceDeps } from '@/server/deps';
import { requireIdentity } from '@/server/request-context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Accepts an invitation.
 *
 * Requires a signed-in caller but no tenant context — the invitee is not yet a
 * member. The token, and the domain layer's requirement that the account email
 * match the invited address, are what authorize the join.
 */
export const POST = withErrorHandling(async (request: Request) => {
  const identity = await requireIdentity();

  const body: unknown = await request.json().catch(() => null);
  const token = (body as { token?: unknown } | null)?.token;

  if (typeof token !== 'string' || token.length === 0) {
    throw validationError('Request body must contain a token string', {
      code: 'invitation.token_missing',
      userMessage: 'This invitation link is not valid.',
    });
  }

  const deps = getServiceDeps();
  const { membership } = await acceptInvitationWithToken(deps, identity, token);

  // The membership that was just created is what authorizes reading the
  // organization back, so the client can be redirected into it.
  const organization = await deps.repos.organizations.findById(
    {
      userId: membership.userId,
      organizationId: membership.organizationId,
      membershipId: membership.id,
      roles: [membership.role],
    },
    membership.organizationId,
  );

  return NextResponse.json({
    organizationId: membership.organizationId,
    slug: organization?.slug ?? null,
    role: membership.role,
  });
});
