import { type App, applicationDefault, getApps, initializeApp } from 'firebase-admin/app';
import { type Auth, getAuth } from 'firebase-admin/auth';

/**
 * Firebase Admin bootstrap, shared by the auth and database layers.
 *
 * It lives in `@pulseos/auth` rather than `@pulseos/database` because
 * `database` already depends on `auth` (for `assertTenantOwned`), and the
 * reverse edge would be a cycle. Firebase is the identity provider, so the
 * auth package is its natural home.
 *
 * Two modes, and the difference is deliberate:
 *
 * - With an emulator host set, the SDK uses no credentials at all. This is the
 *   local and CI path — no GCP project, no key file.
 * - Otherwise Application Default Credentials, which on Cloud Run means the
 *   attached service account. No credential is ever read from a request, and
 *   no key file is read from disk (§53).
 *
 * Server-side only. The Admin SDK bypasses Firestore security rules, so
 * importing this from browser code would bypass authorization entirely.
 */

const APP_NAME = 'pulseos-server';

export function isFirestoreEmulated(): boolean {
  return (process.env.FIRESTORE_EMULATOR_HOST ?? '').length > 0;
}

export function isAuthEmulated(): boolean {
  return (process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '').length > 0;
}

export function isEmulated(): boolean {
  return isFirestoreEmulated() || isAuthEmulated();
}

function resolveProjectId(): string {
  const projectId =
    process.env.GOOGLE_CLOUD_PROJECT ??
    process.env.GCLOUD_PROJECT ??
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ??
    (isEmulated() ? 'pulseos-local' : undefined);

  if (projectId === undefined) {
    throw new Error(
      'GOOGLE_CLOUD_PROJECT is not set. Set it, or set FIRESTORE_EMULATOR_HOST / FIREBASE_AUTH_EMULATOR_HOST to run against the local emulators.',
    );
  }

  return projectId;
}

export function getServerApp(): App {
  const existing = getApps().find((app) => app.name === APP_NAME);
  if (existing !== undefined) return existing;

  const projectId = resolveProjectId();

  // The emulators reject real credentials, and there are none to supply
  // locally — omitting them is what makes an unauthenticated local run work.
  return isEmulated()
    ? initializeApp({ projectId }, APP_NAME)
    : initializeApp({ projectId, credential: applicationDefault() }, APP_NAME);
}

export function getFirebaseAuth(): Auth {
  return getAuth(getServerApp());
}
