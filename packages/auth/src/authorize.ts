import type { TenantContext } from '@pulseos/domain';
import { authorizationError } from '@pulseos/shared';

import type { Permission } from './permission';
import { permissionsForRoles } from './role-permissions';

/**
 * A resource the action targets. Any tenant-owned resource carries an
 * `organizationId` (§7), and it is checked against the context here so that
 * a cross-tenant reference fails authorization rather than reaching a
 * repository.
 */
export interface AuthorizedResource {
  readonly organizationId: string;
}

export function can(ctx: TenantContext, permission: Permission): boolean {
  return permissionsForRoles(ctx.roles).has(permission);
}

/**
 * The single authorization entry point (§9).
 *
 * Throws `AUTHORIZATION_ERROR` rather than returning false, so that a
 * forgotten return value cannot silently allow an action. Use `can()` for
 * UI affordances, never as the enforcement point.
 *
 * The LLM never calls this to decide policy — it is called by application
 * services on the LLM's behalf (§9, §0.12).
 */
export function authorize(
  ctx: TenantContext,
  permission: Permission,
  resource?: AuthorizedResource,
): void {
  if (resource !== undefined && resource.organizationId !== ctx.organizationId) {
    // Reported as a plain authorization failure: confirming that the
    // resource exists in another tenant would itself leak information.
    throw authorizationError(
      `Cross-tenant access denied: context org ${ctx.organizationId} != resource org ${resource.organizationId}`,
      {
        code: 'authorization.cross_tenant',
        details: {
          userId: ctx.userId,
          contextOrganizationId: ctx.organizationId,
          resourceOrganizationId: resource.organizationId,
          permission,
        },
      },
    );
  }

  if (!can(ctx, permission)) {
    throw authorizationError(`Missing permission ${permission}`, {
      code: 'authorization.permission_denied',
      details: {
        userId: ctx.userId,
        organizationId: ctx.organizationId,
        permission,
        roles: ctx.roles,
      },
    });
  }
}

/**
 * Guards a value that claims to belong to the context's tenant.
 *
 * Repositories call this on every document they load, so that a document
 * fetched by id can never be returned to the wrong tenant even if a query
 * predicate is missing.
 */
export function assertTenantOwned<T extends { organizationId: string }>(
  ctx: TenantContext,
  entity: T,
  entityName: string,
): T {
  if (entity.organizationId !== ctx.organizationId) {
    throw authorizationError(`Cross-tenant ${entityName} access denied for user ${ctx.userId}`, {
      code: 'authorization.cross_tenant',
      details: {
        userId: ctx.userId,
        contextOrganizationId: ctx.organizationId,
        resourceOrganizationId: entity.organizationId,
        entityName,
      },
    });
  }

  return entity;
}
