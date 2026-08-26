import type { Invitation, Membership, Organization, TenantContext, User } from '@pulseos/domain';

/**
 * Repository interfaces (§6.1).
 *
 * Business logic depends on these, never on Firestore. Two conventions make
 * tenant isolation structural rather than remembered:
 *
 * 1. Every tenant-scoped method takes `TenantContext` as its first argument.
 *    A caller cannot reach tenant data without having resolved a context.
 * 2. The few methods that necessarily run BEFORE a context exists are marked
 *    `@precontext` with the reason they are safe. They are the bootstrap
 *    path — sign-in, org lookup, invitation acceptance — and each returns
 *    only what that flow needs to establish membership.
 */

export interface UserRepository {
  /**
   * @precontext Identity lookup during sign-in. Users are not tenant-owned
   * (§8: a user may belong to several organizations), so no context exists
   * or is required here.
   */
  findByAuthUid(authUid: string): Promise<User | null>;

  /** @precontext Same rationale as `findByAuthUid`. */
  findByEmail(email: string): Promise<User | null>;

  /** @precontext Called on first sign-in, before any membership exists. */
  create(user: User): Promise<User>;

  findById(ctx: TenantContext, id: string): Promise<User | null>;
}

export interface OrganizationRepository {
  /**
   * @precontext Organization creation necessarily precedes membership in it.
   *
   * Atomic: the organization and its OWNER membership are written together,
   * or neither is. A half-created organization would have no owner and would
   * therefore be unreachable by anyone, including the person who created it.
   *
   * This is a single method rather than two calls inside a generic
   * transaction port because Firestore transactions require the transaction
   * handle to be threaded into every read and write; a `run(fn)` wrapper
   * that cannot do so would provide no atomicity while appearing to.
   */
  createWithOwner(
    organization: Organization,
    ownerMembership: Membership,
  ): Promise<{ organization: Organization; ownerMembership: Membership }>;

  /**
   * @precontext Resolves a URL slug to an organization so that membership
   * can then be checked. Returning an organization here grants nothing —
   * access still requires an active membership.
   */
  findBySlug(slug: string): Promise<Organization | null>;

  findById(ctx: TenantContext, id: string): Promise<Organization | null>;

  update(ctx: TenantContext, organization: Organization): Promise<Organization>;
}

export interface MembershipRepository {
  /**
   * @precontext This is the lookup that BUILDS a TenantContext: it is the
   * proof of access, so it cannot itself require one.
   */
  findByUserAndOrganization(userId: string, organizationId: string): Promise<Membership | null>;

  /** @precontext Powers the organization switcher for a signed-in user. */
  listByUser(userId: string): Promise<readonly Membership[]>;

  /** @precontext Created during org creation and invitation acceptance. */
  create(membership: Membership): Promise<Membership>;

  listByOrganization(ctx: TenantContext): Promise<readonly Membership[]>;

  findById(ctx: TenantContext, id: string): Promise<Membership | null>;

  update(ctx: TenantContext, membership: Membership): Promise<Membership>;
}

export interface InvitationRepository {
  /**
   * @precontext The invitee is by definition not yet a member, so acceptance
   * runs without a context. Lookup is by token hash: possessing the emailed
   * token is the authorization, and the domain layer additionally requires
   * the accepting account's email to match.
   */
  findByTokenHash(tokenHash: string): Promise<Invitation | null>;

  /** @precontext Acceptance writes the ACCEPTED status before membership exists. */
  save(invitation: Invitation): Promise<Invitation>;

  create(ctx: TenantContext, invitation: Invitation): Promise<Invitation>;

  findById(ctx: TenantContext, id: string): Promise<Invitation | null>;

  listByOrganization(ctx: TenantContext): Promise<readonly Invitation[]>;

  update(ctx: TenantContext, invitation: Invitation): Promise<Invitation>;
}

export interface Repositories {
  users: UserRepository;
  organizations: OrganizationRepository;
  memberships: MembershipRepository;
  invitations: InvitationRepository;
}
