import type { Role } from './role';

/**
 * Server-side tenant context (§7).
 *
 * Constructed only after a Firebase token has been verified AND an active
 * membership has been loaded from the database. It is never built from
 * request data — an `organizationId` from the browser is an input to be
 * checked, never proof of access.
 *
 * It lives in the domain package (rather than in `@pulseos/auth`) because
 * both the authorization layer and every repository depend on the type: if
 * it lived in `auth`, `database` would depend on `auth` while `auth` needs
 * `database` to resolve a context, which is a cycle.
 */
export interface TenantContext {
  readonly userId: string;
  readonly organizationId: string;
  readonly membershipId: string;
  readonly roles: readonly Role[];
}
