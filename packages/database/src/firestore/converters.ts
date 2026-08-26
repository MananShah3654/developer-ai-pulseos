import { Timestamp } from 'firebase-admin/firestore';

import type { Invitation, Membership, Organization, User } from '@pulseos/domain';

/**
 * Mapping between domain entities and Firestore documents.
 *
 * Domain entities use `Date`; Firestore returns `Timestamp`. Converting in one
 * place keeps the SDK's types out of the domain layer entirely (§6.1), and
 * makes a future Postgres implementation a matter of writing another mapper.
 *
 * The document id is the entity id and is not duplicated inside the document.
 */

export type FirestoreDoc = Record<string, unknown>;

function toDate(value: unknown, field: string): Date {
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;

  throw new Error(`Expected a timestamp for ${field}, received ${typeof value}`);
}

function toOptionalDate(value: unknown, field: string): Date | null {
  return value === null || value === undefined ? null : toDate(value, field);
}

function requireString(value: unknown, field: string): string {
  if (typeof value !== 'string') {
    throw new Error(`Expected a string for ${field}, received ${typeof value}`);
  }
  return value;
}

export const organizationConverter = {
  toDoc(organization: Organization): FirestoreDoc {
    return {
      name: organization.name,
      slug: organization.slug,
      createdByUserId: organization.createdByUserId,
      createdAt: Timestamp.fromDate(organization.createdAt),
      updatedAt: Timestamp.fromDate(organization.updatedAt),
    };
  },

  fromDoc(id: string, doc: FirestoreDoc): Organization {
    return {
      id,
      name: requireString(doc['name'], 'organization.name'),
      slug: requireString(doc['slug'], 'organization.slug'),
      createdByUserId: requireString(doc['createdByUserId'], 'organization.createdByUserId'),
      createdAt: toDate(doc['createdAt'], 'organization.createdAt'),
      updatedAt: toDate(doc['updatedAt'], 'organization.updatedAt'),
    };
  },
};

export const userConverter = {
  toDoc(user: User): FirestoreDoc {
    return {
      authUid: user.authUid,
      email: user.email,
      displayName: user.displayName,
      photoUrl: user.photoUrl,
      createdAt: Timestamp.fromDate(user.createdAt),
      updatedAt: Timestamp.fromDate(user.updatedAt),
    };
  },

  fromDoc(id: string, doc: FirestoreDoc): User {
    const photoUrl = doc['photoUrl'];

    return {
      id,
      authUid: requireString(doc['authUid'], 'user.authUid'),
      email: requireString(doc['email'], 'user.email'),
      displayName: requireString(doc['displayName'], 'user.displayName'),
      photoUrl: photoUrl === null || photoUrl === undefined ? null : String(photoUrl),
      createdAt: toDate(doc['createdAt'], 'user.createdAt'),
      updatedAt: toDate(doc['updatedAt'], 'user.updatedAt'),
    };
  },
};

export const membershipConverter = {
  toDoc(membership: Membership): FirestoreDoc {
    return {
      organizationId: membership.organizationId,
      userId: membership.userId,
      role: membership.role,
      status: membership.status,
      invitedByUserId: membership.invitedByUserId,
      createdAt: Timestamp.fromDate(membership.createdAt),
      updatedAt: Timestamp.fromDate(membership.updatedAt),
    };
  },

  fromDoc(id: string, doc: FirestoreDoc): Membership {
    const invitedByUserId = doc['invitedByUserId'];

    return {
      id,
      organizationId: requireString(doc['organizationId'], 'membership.organizationId'),
      userId: requireString(doc['userId'], 'membership.userId'),
      role: requireString(doc['role'], 'membership.role') as Membership['role'],
      status: requireString(doc['status'], 'membership.status') as Membership['status'],
      invitedByUserId:
        invitedByUserId === null || invitedByUserId === undefined ? null : String(invitedByUserId),
      createdAt: toDate(doc['createdAt'], 'membership.createdAt'),
      updatedAt: toDate(doc['updatedAt'], 'membership.updatedAt'),
    };
  },
};

export const invitationConverter = {
  toDoc(invitation: Invitation): FirestoreDoc {
    return {
      organizationId: invitation.organizationId,
      email: invitation.email,
      role: invitation.role,
      status: invitation.status,
      tokenHash: invitation.tokenHash,
      expiresAt: Timestamp.fromDate(invitation.expiresAt),
      invitedByUserId: invitation.invitedByUserId,
      createdAt: Timestamp.fromDate(invitation.createdAt),
      acceptedAt: invitation.acceptedAt === null ? null : Timestamp.fromDate(invitation.acceptedAt),
      acceptedByUserId: invitation.acceptedByUserId,
    };
  },

  fromDoc(id: string, doc: FirestoreDoc): Invitation {
    const acceptedByUserId = doc['acceptedByUserId'];

    return {
      id,
      organizationId: requireString(doc['organizationId'], 'invitation.organizationId'),
      email: requireString(doc['email'], 'invitation.email'),
      role: requireString(doc['role'], 'invitation.role') as Invitation['role'],
      status: requireString(doc['status'], 'invitation.status') as Invitation['status'],
      tokenHash: requireString(doc['tokenHash'], 'invitation.tokenHash'),
      expiresAt: toDate(doc['expiresAt'], 'invitation.expiresAt'),
      invitedByUserId: requireString(doc['invitedByUserId'], 'invitation.invitedByUserId'),
      createdAt: toDate(doc['createdAt'], 'invitation.createdAt'),
      acceptedAt: toOptionalDate(doc['acceptedAt'], 'invitation.acceptedAt'),
      acceptedByUserId:
        acceptedByUserId === null || acceptedByUserId === undefined
          ? null
          : String(acceptedByUserId),
    };
  },
};
