import { assertTenantOwned } from '@pulseos/auth';
import type { Invitation, Membership, Organization, TenantContext, User } from '@pulseos/domain';
import { conflictError } from '@pulseos/shared';

import type {
  InvitationRepository,
  MembershipRepository,
  OrganizationRepository,
  Repositories,
  UserRepository,
} from '../repositories/ports';

/**
 * In-memory repositories.
 *
 * TEST AND LOCAL DEVELOPMENT ONLY — a clearly labeled adapter, not a stand-in
 * for a real database (AGENT_PROTOCOL: never silently replace a real
 * integration with fake data). Data does not survive a process restart, and
 * `createWithOwner` here is atomic only because it is single-threaded, not
 * because anything rolls back.
 *
 * It exists so the tenant-isolation suite can run without infrastructure, and
 * so the Firestore implementations have a reference to match.
 */

function clone<T>(value: T): T {
  return structuredClone(value);
}

export class InMemoryUserRepository implements UserRepository {
  constructor(private readonly users = new Map<string, User>()) {}

  async findByAuthUid(authUid: string): Promise<User | null> {
    for (const user of this.users.values()) {
      if (user.authUid === authUid) return clone(user);
    }
    return null;
  }

  async findByEmail(email: string): Promise<User | null> {
    const normalized = email.trim().toLowerCase();

    for (const user of this.users.values()) {
      if (user.email === normalized) return clone(user);
    }
    return null;
  }

  async create(user: User): Promise<User> {
    if (this.users.has(user.id)) {
      throw conflictError(`User ${user.id} already exists`, { code: 'user.already_exists' });
    }

    this.users.set(user.id, clone(user));
    return clone(user);
  }

  async findById(_ctx: TenantContext, id: string): Promise<User | null> {
    const user = this.users.get(id);
    return user === undefined ? null : clone(user);
  }
}

export class InMemoryOrganizationRepository implements OrganizationRepository {
  constructor(
    private readonly memberships: InMemoryMembershipRepository,
    private readonly organizations = new Map<string, Organization>(),
  ) {}

  async createWithOwner(
    organization: Organization,
    ownerMembership: Membership,
  ): Promise<{ organization: Organization; ownerMembership: Membership }> {
    for (const existing of this.organizations.values()) {
      if (existing.slug === organization.slug) {
        throw conflictError(`Organization slug ${organization.slug} is taken`, {
          code: 'organization.slug_taken',
          userMessage: 'That organization URL is already in use.',
        });
      }
    }

    if (ownerMembership.organizationId !== organization.id) {
      throw conflictError('Owner membership does not belong to the new organization', {
        code: 'organization.owner_membership_mismatch',
      });
    }

    // Membership first: if it conflicts, no organization is left behind.
    const created = await this.memberships.create(ownerMembership);

    this.organizations.set(organization.id, clone(organization));

    return { organization: clone(organization), ownerMembership: created };
  }

  async findBySlug(slug: string): Promise<Organization | null> {
    for (const organization of this.organizations.values()) {
      if (organization.slug === slug) return clone(organization);
    }
    return null;
  }

  async findById(ctx: TenantContext, id: string): Promise<Organization | null> {
    const organization = this.organizations.get(id);
    if (organization === undefined) return null;

    // An organization is its own tenant: its id must match the context.
    assertTenantOwned(ctx, { organizationId: organization.id }, 'organization');

    return clone(organization);
  }

  async update(ctx: TenantContext, organization: Organization): Promise<Organization> {
    assertTenantOwned(ctx, { organizationId: organization.id }, 'organization');

    this.organizations.set(organization.id, clone(organization));
    return clone(organization);
  }
}

export class InMemoryMembershipRepository implements MembershipRepository {
  constructor(private readonly memberships = new Map<string, Membership>()) {}

  async findByUserAndOrganization(
    userId: string,
    organizationId: string,
  ): Promise<Membership | null> {
    for (const membership of this.memberships.values()) {
      if (membership.userId === userId && membership.organizationId === organizationId) {
        return clone(membership);
      }
    }
    return null;
  }

  async listByUser(userId: string): Promise<readonly Membership[]> {
    return [...this.memberships.values()]
      .filter((membership) => membership.userId === userId)
      .map(clone);
  }

  async create(membership: Membership): Promise<Membership> {
    if (this.memberships.has(membership.id)) {
      throw conflictError(`Membership ${membership.id} already exists`, {
        code: 'membership.id_taken',
      });
    }

    const duplicate = await this.findByUserAndOrganization(
      membership.userId,
      membership.organizationId,
    );

    if (duplicate !== null) {
      throw conflictError(
        `User ${membership.userId} is already a member of ${membership.organizationId}`,
        { code: 'membership.already_exists', userMessage: 'That person is already a member.' },
      );
    }

    this.memberships.set(membership.id, clone(membership));
    return clone(membership);
  }

  async listByOrganization(ctx: TenantContext): Promise<readonly Membership[]> {
    return [...this.memberships.values()]
      .filter((membership) => membership.organizationId === ctx.organizationId)
      .map(clone);
  }

  async findById(ctx: TenantContext, id: string): Promise<Membership | null> {
    const membership = this.memberships.get(id);
    if (membership === undefined) return null;

    assertTenantOwned(ctx, membership, 'membership');
    return clone(membership);
  }

  async update(ctx: TenantContext, membership: Membership): Promise<Membership> {
    assertTenantOwned(ctx, membership, 'membership');

    this.memberships.set(membership.id, clone(membership));
    return clone(membership);
  }
}

export class InMemoryInvitationRepository implements InvitationRepository {
  constructor(private readonly invitations = new Map<string, Invitation>()) {}

  async findByTokenHash(tokenHash: string): Promise<Invitation | null> {
    for (const invitation of this.invitations.values()) {
      if (invitation.tokenHash === tokenHash) return clone(invitation);
    }
    return null;
  }

  async save(invitation: Invitation): Promise<Invitation> {
    this.invitations.set(invitation.id, clone(invitation));
    return clone(invitation);
  }

  async create(ctx: TenantContext, invitation: Invitation): Promise<Invitation> {
    assertTenantOwned(ctx, invitation, 'invitation');

    this.invitations.set(invitation.id, clone(invitation));
    return clone(invitation);
  }

  async findById(ctx: TenantContext, id: string): Promise<Invitation | null> {
    const invitation = this.invitations.get(id);
    if (invitation === undefined) return null;

    assertTenantOwned(ctx, invitation, 'invitation');
    return clone(invitation);
  }

  async listByOrganization(ctx: TenantContext): Promise<readonly Invitation[]> {
    return [...this.invitations.values()]
      .filter((invitation) => invitation.organizationId === ctx.organizationId)
      .map(clone);
  }

  async update(ctx: TenantContext, invitation: Invitation): Promise<Invitation> {
    assertTenantOwned(ctx, invitation, 'invitation');

    this.invitations.set(invitation.id, clone(invitation));
    return clone(invitation);
  }
}

export function createInMemoryRepositories(): Repositories {
  const memberships = new InMemoryMembershipRepository();

  return {
    users: new InMemoryUserRepository(),
    organizations: new InMemoryOrganizationRepository(memberships),
    memberships,
    invitations: new InMemoryInvitationRepository(),
  };
}
