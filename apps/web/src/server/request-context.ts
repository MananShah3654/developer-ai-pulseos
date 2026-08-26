import 'server-only';

import {
  listActiveMembershipsForUser,
  resolveTenantContext,
  SESSION_COOKIE_NAME,
  verifySessionCookie,
  type VerifiedIdentity,
} from '@pulseos/auth';
import type { Organization, TenantContext } from '@pulseos/domain';
import { AppError, authenticationError, authorizationError } from '@pulseos/shared';
import { cookies } from 'next/headers';

import { getServiceDeps } from './deps';

/**
 * Turning a request into an identity, and an identity into a tenant context.
 *
 * Every authenticated route starts here. Nothing downstream may derive who the
 * caller is from anything else — not a header, not a body field, not a query
 * parameter (§7, §52).
 */

export async function getIdentity(): Promise<VerifiedIdentity | null> {
  const cookie = (await cookies()).get(SESSION_COOKIE_NAME)?.value;

  if (cookie === undefined) return null;

  try {
    return await verifySessionCookie(cookie);
  } catch {
    // An expired or revoked cookie is "not signed in", not an error worth
    // surfacing: the caller decides whether that is fatal.
    return null;
  }
}

export async function requireIdentity(): Promise<VerifiedIdentity> {
  const identity = await getIdentity();

  if (identity === null) {
    throw authenticationError('No valid session cookie on the request', {
      code: 'request.unauthenticated',
    });
  }

  return identity;
}

/**
 * The single denial used for every "you cannot get into this organization"
 * outcome.
 *
 * Category, code and message are identical whether the organization does not
 * exist, the caller has no user record, or the caller is simply not a member.
 * Any difference between those — including a different error *code* or a 401
 * instead of a 403 — turns the route into an oracle for enumerating which
 * organizations exist.
 */
function organizationAccessDenied(reason: string, details: Record<string, unknown>) {
  return authorizationError(reason, {
    code: 'organization.access_denied',
    userMessage: 'You do not have access to this organization.',
    details,
  });
}

/**
 * Resolves the tenant context for an organization named by URL slug.
 *
 * The slug comes from the request and is therefore a claim: it is resolved to
 * an organization, and then membership is checked server-side (§7).
 */
export async function requireTenantContext(
  slug: string,
): Promise<{ ctx: TenantContext; organization: Organization; identity: VerifiedIdentity }> {
  const identity = await requireIdentity();
  const deps = getServiceDeps();

  const organization = await deps.repos.organizations.findBySlug(slug);

  if (organization === null) {
    throw organizationAccessDenied(`No organization with slug ${slug}`, { slug });
  }

  try {
    const ctx = await resolveTenantContext(
      { users: deps.repos.users, memberships: deps.repos.memberships },
      { authUid: identity.authUid, organizationId: organization.id },
    );

    return { ctx, organization, identity };
  } catch (error) {
    const code = AppError.isAppError(error) ? error.code : undefined;

    // A missing user record and a missing membership both mean "not a member"
    // and must be reported exactly as a missing organization is. A suspended
    // membership is deliberately distinguishable: only a former member can
    // reach it, so it leaks nothing they did not already know.
    if (code === 'tenant_context.user_missing' || code === 'tenant_context.not_a_member') {
      throw organizationAccessDenied(AppError.from(error).message, {
        slug,
        organizationId: organization.id,
      });
    }

    throw error;
  }
}

/** The organizations the signed-in user may act in, for the switcher. */
export async function getMyOrganizations(): Promise<
  { organization: Organization; role: string }[]
> {
  const identity = await getIdentity();
  if (identity === null) return [];

  const deps = getServiceDeps();

  const { user, memberships } = await listActiveMembershipsForUser(
    { users: deps.repos.users, memberships: deps.repos.memberships },
    identity.authUid,
  );

  const results: { organization: Organization; role: string }[] = [];

  for (const membership of memberships) {
    const ctx: TenantContext = {
      userId: user.id,
      organizationId: membership.organizationId,
      membershipId: membership.id,
      roles: [membership.role],
    };

    const organization = await deps.repos.organizations.findById(ctx, membership.organizationId);

    if (organization !== null) results.push({ organization, role: membership.role });
  }

  return results;
}
