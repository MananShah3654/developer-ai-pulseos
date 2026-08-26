import { authorize } from '@pulseos/auth';
import {
  activateMembership,
  changeMembershipRole,
  type Membership,
  type Role,
  suspendMembership,
  type TenantContext,
} from '@pulseos/domain';
import { conflictError, notFoundError } from '@pulseos/shared';

import type { ServiceDeps } from './identity-service';

export async function listMembers(
  { repos }: ServiceDeps,
  ctx: TenantContext,
): Promise<readonly Membership[]> {
  authorize(ctx, 'members.read');

  return repos.memberships.listByOrganization(ctx);
}

async function loadMembership(
  { repos }: ServiceDeps,
  ctx: TenantContext,
  membershipId: string,
): Promise<Membership> {
  // findById is tenant-guarded: a membership from another organization throws
  // rather than returning, so this cannot be used to reach across tenants.
  const membership = await repos.memberships.findById(ctx, membershipId);

  if (membership === null) {
    throw notFoundError(`Membership ${membershipId} not found`, {
      code: 'membership.not_found',
    });
  }

  return membership;
}

export async function changeMemberRole(
  deps: ServiceDeps,
  ctx: TenantContext,
  membershipId: string,
  role: Role,
): Promise<Membership> {
  authorize(ctx, 'members.manage');

  const membership = await loadMembership(deps, ctx, membershipId);

  if (membership.userId === ctx.userId) {
    // Self-demotion is not merely the last-owner problem: an owner demoting
    // themselves while another owner exists would silently drop their own
    // ability to undo it. Make it an explicit, separate action later.
    throw conflictError('An owner cannot change their own role', {
      code: 'membership.self_role_change',
      userMessage: 'Ask another owner to change your role.',
    });
  }

  const all = await deps.repos.memberships.listByOrganization(ctx);
  const updated = changeMembershipRole(membership, role, all, deps.clock.now());

  return deps.repos.memberships.update(ctx, updated);
}

export async function suspendMember(
  deps: ServiceDeps,
  ctx: TenantContext,
  membershipId: string,
): Promise<Membership> {
  authorize(ctx, 'members.manage');

  const membership = await loadMembership(deps, ctx, membershipId);

  if (membership.userId === ctx.userId) {
    throw conflictError('An owner cannot suspend themselves', {
      code: 'membership.self_suspend',
      userMessage: 'Ask another owner to suspend your access.',
    });
  }

  const all = await deps.repos.memberships.listByOrganization(ctx);
  const updated = suspendMembership(membership, all, deps.clock.now());

  return deps.repos.memberships.update(ctx, updated);
}

export async function reactivateMember(
  deps: ServiceDeps,
  ctx: TenantContext,
  membershipId: string,
): Promise<Membership> {
  authorize(ctx, 'members.manage');

  const membership = await loadMembership(deps, ctx, membershipId);
  const updated = activateMembership(membership, deps.clock.now());

  return deps.repos.memberships.update(ctx, updated);
}
