import { inviteMember, listInvitations } from '@pulseos/application';
import { isRole } from '@pulseos/domain';
import { validationError } from '@pulseos/shared';
import { NextResponse } from 'next/server';

import { withErrorHandling } from '@/server/api-error';
import { getServiceDeps } from '@/server/deps';
import { enforceRateLimit } from '@/server/rate-limit';
import { requireTenantContext } from '@/server/request-context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteParams {
  params: Promise<{ slug: string }>;
}

export const GET = withErrorHandling(async (_request: Request, { params }: RouteParams) => {
  const { slug } = await params;
  const { ctx } = await requireTenantContext(slug);

  const invitations = await listInvitations(getServiceDeps(), ctx);

  return NextResponse.json({
    invitations: invitations.map((invitation) => ({
      id: invitation.id,
      email: invitation.email,
      role: invitation.role,
      status: invitation.status,
      expiresAt: invitation.expiresAt.toISOString(),
    })),
  });
});

/**
 * Invites someone by email. Requires members.manage.
 *
 * The response carries the acceptance URL because there is no mail transport
 * yet. That is a deliberate, visible gap rather than a silent one: sending it
 * to the inviter is not the same as emailing the invitee, and this must be
 * replaced before any real deployment.
 */
export const POST = withErrorHandling(async (request: Request, { params }: RouteParams) => {
  const { slug } = await params;
  const { ctx } = await requireTenantContext(slug);
  await enforceRateLimit(ctx, 'WRITE');

  const body: unknown = await request.json().catch(() => null);
  const email = (body as { email?: unknown } | null)?.email;
  const role = (body as { role?: unknown } | null)?.role;

  if (typeof email !== 'string') {
    throw validationError('Request body must contain an email string', {
      code: 'invitation.email_missing',
      userMessage: 'Enter an email address.',
    });
  }

  if (!isRole(role)) {
    throw validationError(`Invalid role: ${JSON.stringify(role)}`, {
      code: 'invitation.role_invalid',
      userMessage: 'Choose a valid role.',
    });
  }

  const { invitation, token } = await inviteMember(getServiceDeps(), ctx, { email, role });

  return NextResponse.json(
    {
      id: invitation.id,
      email: invitation.email,
      role: invitation.role,
      expiresAt: invitation.expiresAt.toISOString(),
      acceptUrl: `/invite/${token}`,
    },
    { status: 201 },
  );
});
