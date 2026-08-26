import { type App, applicationDefault, getApps, initializeApp } from 'firebase-admin/app';
import { type Firestore, getFirestore } from 'firebase-admin/firestore';

/**
 * Firestore access for server-side code.
 *
 * Two modes, and the difference is deliberate rather than incidental:
 *
 * - When `FIRESTORE_EMULATOR_HOST` is set, the Admin SDK talks to the local
 *   emulator and no credentials are used or required. This is the local and
 *   CI path.
 * - Otherwise the SDK uses Application Default Credentials, which on Cloud Run
 *   means the attached service account. No key file is ever read from disk in
 *   production (§53: secrets come from Secret Manager, not the repository).
 *
 * This module never reads a credential from a request, and must only be
 * imported by server-side code — the Admin SDK bypasses Firestore security
 * rules, so reaching it from the browser would bypass authorization entirely.
 */

const APP_NAME = 'pulseos-server';

export function isEmulated(): boolean {
  return (process.env.FIRESTORE_EMULATOR_HOST ?? '').length > 0;
}

function resolveProjectId(): string {
  const projectId =
    process.env.GOOGLE_CLOUD_PROJECT ??
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ??
    (isEmulated() ? 'pulseos-local' : undefined);

  if (projectId === undefined) {
    throw new Error(
      'GOOGLE_CLOUD_PROJECT is not set. Set it, or set FIRESTORE_EMULATOR_HOST to run against the local emulator.',
    );
  }

  return projectId;
}

function getServerApp(): App {
  const existing = getApps().find((app) => app.name === APP_NAME);
  if (existing !== undefined) return existing;

  const projectId = resolveProjectId();

  // The emulator rejects real credentials, and there are none to supply
  // locally — omitting them is what makes an unauthenticated local run work.
  return isEmulated()
    ? initializeApp({ projectId }, APP_NAME)
    : initializeApp({ projectId, credential: applicationDefault() }, APP_NAME);
}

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
