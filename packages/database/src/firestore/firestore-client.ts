import { getServerApp, isEmulated, isFirestoreEmulated } from '@pulseos/auth';
import { type Firestore, getFirestore } from 'firebase-admin/firestore';

/**
 * Firestore access for server-side code.
 *
 * The Firebase Admin app itself is bootstrapped in `@pulseos/auth` — Firebase
 * is the identity provider, and this package already depends on that one, so
 * putting the bootstrap there avoids a dependency cycle.
 *
 * Server-side only: the Admin SDK bypasses Firestore security rules, so
 * reaching it from the browser would bypass authorization entirely.
 */

export { isEmulated, isFirestoreEmulated };

let firestore: Firestore | undefined;

export function getFirestoreDb(): Firestore {
  if (firestore === undefined) {
    firestore = getFirestore(getServerApp());
    firestore.settings({ ignoreUndefinedProperties: false });
  }

  return firestore;
}

/** Test hook: drops the memoized handle so a suite can point at a fresh emulator. */
export function resetFirestoreForTests(): void {
  firestore = undefined;
}

/** Firestore collection names (§14). */
export const COLLECTIONS = {
  organizations: 'organizations',
  users: 'users',
  memberships: 'memberships',
  invitations: 'invitations',

  /**
   * Not in the §14 list, and deliberately so.
   *
   * Firestore has no unique constraint. An organization slug appears in URLs,
   * so two organizations sharing one would break routing. A document keyed by
   * the slug gives the transaction something to lock: a transactional *query*
   * does not prevent a concurrent insert of a document that did not yet exist
   * when the query ran, but a document read does.
   */
  organizationSlugs: 'organizationSlugs',
} as const;

/** Work-system collections (§14). */
export const WORK_COLLECTIONS = {
  projects: 'projects',
  projectMembers: 'projectMembers',
  workItems: 'workItems',
  requirements: 'requirements',
  releases: 'releases',
} as const;
