import { authorize } from '@pulseos/auth';
import {
  createOrganization,
  createOwnerMembership,
  type Membership,
  type Organization,
  renameOrganization,
  type TenantContext,
  type User,
} from '@pulseos/domain';
import { notFoundError } from '@pulseos/shared';

import type { ServiceDeps } from './identity-service';

export interface CreateOrganizationInput {
  readonly name: string;
  readonly slug?: string;
}

/**
 * Creates an organization with the calling user as its OWNER (§8).
 *
 * There is no permission check: any authenticated user may create an
 * organization, and the permission system only has meaning *inside* one. The
 * authenticated user is taken from the resolved `User`, never from input.
 */
export async function createOrganizationForUser(
  { repos, clock, ids }: ServiceDeps,
  user: User,
  input: CreateOrganizationInput,
): Promise<{ organization: Organization; ownerMembership: Membership }> {
  const now = clock.now();

  const organization = createOrganization({
    id: ids.next('org'),
    name: input.name,
    ...(input.slug === undefined ? {} : { slug: input.slug }),
    createdByUserId: user.id,
    now,
  });

  const ownerMembership = createOwnerMembership({
    id: ids.next('mem'),
    organizationId: organization.id,
    userId: user.id,
    now,
  });

  // Atomic: an organization without its owner would be unreachable.
  return repos.organizations.createWithOwner(organization, ownerMembership);
}

export async function getOrganization(
  { repos }: ServiceDeps,
  ctx: TenantContext,
): Promise<Organization> {
  authorize(ctx, 'organization.read');

  const organization = await repos.organizations.findById(ctx, ctx.organizationId);

  if (organization === null) {
    throw notFoundError(`Organization ${ctx.organizationId} not found`, {
      code: 'organization.not_found',
    });
  }

  return organization;
}

export async function renameOrganizationForContext(
  deps: ServiceDeps,
  ctx: TenantContext,
  name: string,
): Promise<Organization> {
  authorize(ctx, 'organization.manage');

  const organization = await getOrganization(deps, ctx);

  return deps.repos.organizations.update(
    ctx,
    renameOrganization(organization, name, deps.clock.now()),
  );
}
