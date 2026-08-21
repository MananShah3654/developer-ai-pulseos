import { describe, expect, it } from 'vitest';

import { ROLES, type Role, type TenantContext } from '@pulseos/domain';
import { AppError } from '@pulseos/shared';

import { assertTenantOwned, authorize, can } from '../authorize';
import { PERMISSIONS } from '../permission';
import { permissionsForRole } from '../role-permissions';

function ctxWith(roles: Role[], organizationId = 'org_a'): TenantContext {
  return { userId: 'user_1', organizationId, membershipId: 'mem_1', roles };
}

describe('authorize', () => {
  it('allows an owner everything in the vocabulary', () => {
    const ctx = ctxWith(['OWNER']);

    for (const permission of PERMISSIONS) {
      expect(() => authorize(ctx, permission)).not.toThrow();
    }
  });

  it('denies a permission the role does not hold', () => {
    const ctx = ctxWith(['DEVELOPER']);

    expect(() => authorize(ctx, 'members.manage')).toThrowError(AppError);
    expect(() => authorize(ctx, 'organization.manage')).toThrowError(/Missing permission/);
  });

  it('throws rather than returning false, so a missing check cannot pass silently', () => {
    const ctx = ctxWith(['CLIENT']);

    let threw = false;
    try {
      authorize(ctx, 'work.create');
    } catch (error) {
      threw = true;
      expect(AppError.isAppError(error)).toBe(true);
      expect((error as AppError).category).toBe('AUTHORIZATION_ERROR');
      expect((error as AppError).httpStatus).toBe(403);
    }
    expect(threw).toBe(true);
  });

  it('denies a resource from another tenant even when the role has the permission', () => {
    const ctx = ctxWith(['OWNER'], 'org_a');

    expect(() => authorize(ctx, 'work.read', { organizationId: 'org_b' })).toThrowError(
      /Cross-tenant/,
    );
  });

  it('allows a resource from the context tenant', () => {
    const ctx = ctxWith(['MANAGER'], 'org_a');

    expect(() => authorize(ctx, 'work.read', { organizationId: 'org_a' })).not.toThrow();
  });

  it('checks tenancy before permission, so denial never confirms a foreign resource', () => {
    const ctx = ctxWith(['CLIENT'], 'org_a');

    // The client lacks members.manage AND the resource is foreign. The
    // cross-tenant branch must win, and must not reveal which it was.
    const error = (() => {
      try {
        authorize(ctx, 'members.manage', { organizationId: 'org_b' });
        return null;
      } catch (caught) {
        return caught as AppError;
      }
    })();

    expect(error?.code).toBe('authorization.cross_tenant');
    expect(error?.toPublicJSON().error.message).toBe('You do not have access to this.');
  });

  it('never leaks the other tenant id to a client', () => {
    const ctx = ctxWith(['OWNER'], 'org_a');

    try {
      authorize(ctx, 'work.read', { organizationId: 'org_secret_b' });
    } catch (error) {
      expect(JSON.stringify((error as AppError).toPublicJSON())).not.toContain('org_secret_b');
    }
  });
});

describe('role matrix', () => {
  it('grants every role at least read access to its organization', () => {
    for (const role of ROLES) {
      expect(permissionsForRole(role)).toContain('organization.read');
    }
  });

  it('keeps clients out of the member list and integrations', () => {
    const client = ctxWith(['CLIENT']);

    expect(can(client, 'members.read')).toBe(false);
    expect(can(client, 'jira.read')).toBe(false);
    expect(can(client, 'github.read')).toBe(false);
    expect(can(client, 'ai.execute')).toBe(false);
  });

  it('only owners may manage the organization or its members', () => {
    for (const role of ROLES) {
      const allowed = can(ctxWith([role]), 'organization.manage');
      expect(allowed).toBe(role === 'OWNER');
    }
  });

  it('unions permissions across multiple roles', () => {
    expect(can(ctxWith(['CLIENT', 'DEVELOPER']), 'work.create')).toBe(true);
  });

  it('grants nothing to a context with no roles', () => {
    const ctx = ctxWith([]);

    for (const permission of PERMISSIONS) {
      expect(can(ctx, permission)).toBe(false);
    }
  });
});

describe('assertTenantOwned', () => {
  it('returns entities belonging to the context tenant', () => {
    const ctx = ctxWith(['DEVELOPER'], 'org_a');
    const entity = { organizationId: 'org_a', id: 'work_1' };

    expect(assertTenantOwned(ctx, entity, 'workItem')).toBe(entity);
  });

  it('rejects an entity loaded from another tenant', () => {
    const ctx = ctxWith(['OWNER'], 'org_a');

    expect(() =>
      assertTenantOwned(ctx, { organizationId: 'org_b', id: 'work_1' }, 'workItem'),
    ).toThrowError(/Cross-tenant workItem/);
  });
});
