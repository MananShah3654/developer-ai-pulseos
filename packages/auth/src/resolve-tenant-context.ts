import {
  isActiveMembership,
  type Membership,
  type TenantContext,
  type User,
} from '@pulseos/domain';
import { authenticationError, authorizationError } from '@pulseos/shared';

/**
 * Tenant context resolution (§7).
 *
 * This is the single place a `TenantContext` comes into existence. It takes an
 * *already verified* identity plus a claimed organization, and either returns
 * a context backed by a real active membership or throws.
 *
 * The repositories arrive as parameters rather than imports: `@pulseos/database`
 * depends on this package, so importing it back would be a cycle. The two
 * minimal shapes below are exactly what resolution needs, and the real
 * repositories satisfy them structurally.
 */

export interface UserLookup {
  findByAuthUid(authUid: string): Promise<User | null>;
}

export interface MembershipLookup {
  findByUserAndOrganization(userId: string, organizationId: string): Promise<Membership | null>;
  listByUser(userId: string): Promise<readonly Membership[]>;
}

export interface TenantContextDeps {
  readonly users: UserLookup;
  readonly memberships: MembershipLookup;
}

export interface ResolveTenantContextInput {
  /** Firebase UID from a verified session cookie — never from request data. */
  readonly authUid: string;
  /**
   * The organization the request claims to act on, typically from the URL.
   *
   * Accepting it as an input is fine; it is treated as a claim to be checked,
   * never as proof of access (§7).
   */
  readonly organizationId: string;
}

export async function resolveTenantContext(
  { users, memberships }: TenantContextDeps,
  { authUid, organizationId }: ResolveTenantContextInput,
): Promise<TenantContext> {
  const user = await users.findByAuthUid(authUid);

  if (user === null) {
    throw authenticationError(`No user record for Firebase uid ${authUid}`, {
      code: 'tenant_context.user_missing',
    });
  }

  const membership = await memberships.findByUserAndOrganization(user.id, organizationId);

  // Deliberately AUTHORIZATION_ERROR, not NOT_FOUND. A "no such organization"
  // response would let anyone probe which organization slugs exist.
  if (membership === null) {
    throw authorizationError(
      `User ${user.id} has no membership in organization ${organizationId}`,
      {
        code: 'tenant_context.not_a_member',
        details: { userId: user.id, organizationId },
      },
    );
  }

  if (!isActiveMembership(membership)) {
    throw authorizationError(`Membership ${membership.id} is not active`, {
      code: 'tenant_context.membership_inactive',
      userMessage: 'Your access to this organization has been suspended.',
      details: { userId: user.id, organizationId, status: membership.status },
    });
  }

  return {
    userId: user.id,
    organizationId,
    membershipId: membership.id,
    // A membership carries exactly one role today. The context holds a list
    // because §7 defines it that way and because multiple roles are the
    // likelier future, not because a second one can appear now.
    roles: [membership.role],
  };
}

/**
 * The organizations a signed-in user may act in, for the organization
 * switcher and for choosing a default landing organization.
 */
export async function listActiveMembershipsForUser(
  { users, memberships }: TenantContextDeps,
  authUid: string,
): Promise<{ user: User; memberships: readonly Membership[] }> {
  const user = await users.findByAuthUid(authUid);

  if (user === null) {
    throw authenticationError(`No user record for Firebase uid ${authUid}`, {
      code: 'tenant_context.user_missing',
    });
  }

  const all = await memberships.listByUser(user.id);

  return { user, memberships: all.filter(isActiveMembership) };
}
