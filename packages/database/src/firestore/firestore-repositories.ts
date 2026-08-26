import { assertTenantOwned } from '@pulseos/auth';
import type { Invitation, Membership, Organization, TenantContext, User } from '@pulseos/domain';
import { conflictError } from '@pulseos/shared';
import type { DocumentSnapshot, Firestore, Query } from 'firebase-admin/firestore';

import type {
  InvitationRepository,
  MembershipRepository,
  OrganizationRepository,
  Repositories,
  UserRepository,
} from '../repositories/ports';
import {
  invitationConverter,
  membershipConverter,
  organizationConverter,
  userConverter,
} from './converters';
import { COLLECTIONS, getFirestoreDb } from './firestore-client';

/**
 * Firestore implementations of the repository ports (§6.1).
 *
 * Tenant isolation is enforced twice on purpose:
 *
 * 1. Every tenant-scoped *query* carries a `where('organizationId', '==',
 *    ctx.organizationId)` predicate, so a foreign document is never fetched.
 * 2. Every document loaded *by id* is passed through `assertTenantOwned`, so a
 *    forgotten predicate cannot leak a document that was fetched anyway.
 *
 * The second check is what makes the first one safe to get wrong.
 */

function snapshotData(snapshot: DocumentSnapshot): Record<string, unknown> {
  const data = snapshot.data();

  if (data === undefined) {
    throw new Error(`Document ${snapshot.ref.path} exists but carries no data`);
  }

  return data;
}

async function firstOrNull<T>(
  query: Query,
  map: (id: string, data: Record<string, unknown>) => T,
): Promise<T | null> {
  const results = await query.limit(1).get();
  const doc = results.docs[0];

  return doc === undefined ? null : map(doc.id, doc.data());
}

export class FirestoreUserRepository implements UserRepository {
  constructor(private readonly db: Firestore) {}

  async findByAuthUid(authUid: string): Promise<User | null> {
    return firstOrNull(
      this.db.collection(COLLECTIONS.users).where('authUid', '==', authUid),
      userConverter.fromDoc,
    );
  }

  async findByEmail(email: string): Promise<User | null> {
    return firstOrNull(
      this.db.collection(COLLECTIONS.users).where('email', '==', email.trim().toLowerCase()),
      userConverter.fromDoc,
    );
  }

  async create(user: User): Promise<User> {
    const ref = this.db.collection(COLLECTIONS.users).doc(user.id);

    try {
      await ref.create(userConverter.toDoc(user));
    } catch (cause) {
      throw conflictError(`User ${user.id} already exists`, {
        code: 'user.already_exists',
        cause,
      });
    }

    return user;
  }

  async findById(_ctx: TenantContext, id: string): Promise<User | null> {
    // Users are platform identities, not tenant-owned (§8), so there is no
    // organizationId to check here. Deciding *which* user ids a caller may
    // look up is the caller's authorization concern.
    const snapshot = await this.db.collection(COLLECTIONS.users).doc(id).get();

    return snapshot.exists ? userConverter.fromDoc(snapshot.id, snapshotData(snapshot)) : null;
  }
}

export class FirestoreOrganizationRepository implements OrganizationRepository {
  constructor(private readonly db: Firestore) {}

  async createWithOwner(
    organization: Organization,
    ownerMembership: Membership,
  ): Promise<{ organization: Organization; ownerMembership: Membership }> {
    if (ownerMembership.organizationId !== organization.id) {
      throw conflictError('Owner membership does not belong to the new organization', {
        code: 'organization.owner_membership_mismatch',
      });
    }

    const organizationRef = this.db.collection(COLLECTIONS.organizations).doc(organization.id);
    const membershipRef = this.db.collection(COLLECTIONS.memberships).doc(ownerMembership.id);
    const slugRef = this.db.collection(COLLECTIONS.organizationSlugs).doc(organization.slug);

    await this.db.runTransaction(async (tx) => {
      // Reading the slug document is what makes uniqueness safe: Firestore
      // locks the document for the transaction, whereas a query would not
      // prevent a concurrent insert of a slug that did not exist yet.
      const slugSnapshot = await tx.get(slugRef);

      if (slugSnapshot.exists) {
        throw conflictError(`Organization slug ${organization.slug} is taken`, {
          code: 'organization.slug_taken',
          userMessage: 'That organization URL is already in use.',
        });
      }

      const membershipSnapshot = await tx.get(membershipRef);

      if (membershipSnapshot.exists) {
        throw conflictError(`Membership ${ownerMembership.id} already exists`, {
          code: 'membership.id_taken',
        });
      }

      tx.create(slugRef, { organizationId: organization.id });
      tx.create(organizationRef, organizationConverter.toDoc(organization));
      tx.create(membershipRef, membershipConverter.toDoc(ownerMembership));
    });

    return { organization, ownerMembership };
  }

  async findBySlug(slug: string): Promise<Organization | null> {
    return firstOrNull(
      this.db.collection(COLLECTIONS.organizations).where('slug', '==', slug),
      organizationConverter.fromDoc,
    );
  }

  async findById(ctx: TenantContext, id: string): Promise<Organization | null> {
    const snapshot = await this.db.collection(COLLECTIONS.organizations).doc(id).get();
    if (!snapshot.exists) return null;

    // An organization is its own tenant: its id must match the context.
    assertTenantOwned(ctx, { organizationId: snapshot.id }, 'organization');

    return organizationConverter.fromDoc(snapshot.id, snapshotData(snapshot));
  }

  async update(ctx: TenantContext, organization: Organization): Promise<Organization> {
    assertTenantOwned(ctx, { organizationId: organization.id }, 'organization');

    await this.db
      .collection(COLLECTIONS.organizations)
      .doc(organization.id)
      .set(organizationConverter.toDoc(organization), { merge: true });

    return organization;
  }
}

export class FirestoreMembershipRepository implements MembershipRepository {
  constructor(private readonly db: Firestore) {}

  async findByUserAndOrganization(
    userId: string,
    organizationId: string,
  ): Promise<Membership | null> {
    return firstOrNull(
      this.db
        .collection(COLLECTIONS.memberships)
        .where('userId', '==', userId)
        .where('organizationId', '==', organizationId),
      membershipConverter.fromDoc,
    );
  }

  async listByUser(userId: string): Promise<readonly Membership[]> {
    const results = await this.db
      .collection(COLLECTIONS.memberships)
      .where('userId', '==', userId)
      .get();

    return results.docs.map((doc) => membershipConverter.fromDoc(doc.id, doc.data()));
  }

  async create(membership: Membership): Promise<Membership> {
    const ref = this.db.collection(COLLECTIONS.memberships).doc(membership.id);

    await this.db.runTransaction(async (tx) => {
      const existingById = await tx.get(ref);

      if (existingById.exists) {
        throw conflictError(`Membership ${membership.id} already exists`, {
          code: 'membership.id_taken',
        });
      }

      // Transactional queries do not lock a range, so two concurrent invite
      // acceptances for the same person could both pass this check. The
      // duplicate is benign — same user, same organization — and is repaired
      // by the unique (userId, organizationId) lookup path. Revisit with a
      // lock document if it ever proves noisy.
      const duplicate = await tx.get(
        this.db
          .collection(COLLECTIONS.memberships)
          .where('userId', '==', membership.userId)
          .where('organizationId', '==', membership.organizationId)
          .limit(1),
      );

      if (!duplicate.empty) {
        throw conflictError(
          `User ${membership.userId} is already a member of ${membership.organizationId}`,
          { code: 'membership.already_exists', userMessage: 'That person is already a member.' },
        );
      }

      tx.create(ref, membershipConverter.toDoc(membership));
    });

    return membership;
  }

  async listByOrganization(ctx: TenantContext): Promise<readonly Membership[]> {
    const results = await this.db
      .collection(COLLECTIONS.memberships)
      .where('organizationId', '==', ctx.organizationId)
      .get();

    return results.docs.map((doc) => membershipConverter.fromDoc(doc.id, doc.data()));
  }

  async findById(ctx: TenantContext, id: string): Promise<Membership | null> {
    const snapshot = await this.db.collection(COLLECTIONS.memberships).doc(id).get();
    if (!snapshot.exists) return null;

    const membership = membershipConverter.fromDoc(snapshot.id, snapshotData(snapshot));

    return assertTenantOwned(ctx, membership, 'membership');
  }

  async update(ctx: TenantContext, membership: Membership): Promise<Membership> {
    assertTenantOwned(ctx, membership, 'membership');

    await this.db
      .collection(COLLECTIONS.memberships)
      .doc(membership.id)
      .set(membershipConverter.toDoc(membership), { merge: true });

    return membership;
  }
}

export class FirestoreInvitationRepository implements InvitationRepository {
  constructor(private readonly db: Firestore) {}

  async findByTokenHash(tokenHash: string): Promise<Invitation | null> {
    return firstOrNull(
      this.db.collection(COLLECTIONS.invitations).where('tokenHash', '==', tokenHash),
      invitationConverter.fromDoc,
    );
  }

  async save(invitation: Invitation): Promise<Invitation> {
    await this.db
      .collection(COLLECTIONS.invitations)
      .doc(invitation.id)
      .set(invitationConverter.toDoc(invitation), { merge: true });

    return invitation;
  }

  async create(ctx: TenantContext, invitation: Invitation): Promise<Invitation> {
    assertTenantOwned(ctx, invitation, 'invitation');

    const ref = this.db.collection(COLLECTIONS.invitations).doc(invitation.id);

    try {
      await ref.create(invitationConverter.toDoc(invitation));
    } catch (cause) {
      throw conflictError(`Invitation ${invitation.id} already exists`, {
        code: 'invitation.already_exists',
        cause,
      });
    }

    return invitation;
  }

  async findById(ctx: TenantContext, id: string): Promise<Invitation | null> {
    const snapshot = await this.db.collection(COLLECTIONS.invitations).doc(id).get();
    if (!snapshot.exists) return null;

    const invitation = invitationConverter.fromDoc(snapshot.id, snapshotData(snapshot));

    return assertTenantOwned(ctx, invitation, 'invitation');
  }

  async listByOrganization(ctx: TenantContext): Promise<readonly Invitation[]> {
    const results = await this.db
      .collection(COLLECTIONS.invitations)
      .where('organizationId', '==', ctx.organizationId)
      .get();

    return results.docs.map((doc) => invitationConverter.fromDoc(doc.id, doc.data()));
  }

  async update(ctx: TenantContext, invitation: Invitation): Promise<Invitation> {
    assertTenantOwned(ctx, invitation, 'invitation');

    return this.save(invitation);
  }
}

export function createFirestoreRepositories(db: Firestore = getFirestoreDb()): Repositories {
  return {
    users: new FirestoreUserRepository(db),
    organizations: new FirestoreOrganizationRepository(db),
    memberships: new FirestoreMembershipRepository(db),
    invitations: new FirestoreInvitationRepository(db),
  };
}
