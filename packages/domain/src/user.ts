import { assertNonEmptyString, assertValidEmail } from './validation';

/**
 * A platform identity. Users are NOT tenant-scoped: one user may hold
 * memberships in several organizations (§8), so `User` carries no
 * `organizationId`. Tenant-scoped facts belong on `Membership`.
 */
export interface User {
  readonly id: string;
  /** Firebase Authentication UID. The link to the identity provider. */
  readonly authUid: string;
  readonly email: string;
  readonly displayName: string;
  readonly photoUrl: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface CreateUserInput {
  id: string;
  authUid: string;
  email: string;
  displayName?: string;
  photoUrl?: string | null;
  now: Date;
}

export function createUser({
  id,
  authUid,
  email,
  displayName,
  photoUrl = null,
  now,
}: CreateUserInput): User {
  const validEmail = assertValidEmail(email);
  const name =
    displayName === undefined || displayName.trim().length === 0
      ? (validEmail.split('@')[0] ?? validEmail)
      : assertNonEmptyString(displayName, 'Display name', { min: 1, max: 120 });

  return {
    id,
    authUid,
    email: validEmail,
    displayName: name,
    photoUrl,
    createdAt: now,
    updatedAt: now,
  };
}
