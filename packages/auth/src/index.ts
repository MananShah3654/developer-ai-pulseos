import 'server-only';

/**
 * @pulseos/auth
 *
 * Authentication and authorization:
 *
 * - the permission vocabulary, the role -> permission matrix, and the single
 *   `authorize()` entry point (§9)
 * - Firebase Admin bootstrap and session cookie handling (§8)
 * - tenant context resolution (§7)
 *
 * Server-side only — the Admin SDK bypasses Firestore security rules. The
 * `server-only` import above turns an accidental client-component import
 * into a build-time failure (§52) rather than relying on the Admin SDK's
 * Node built-ins to fail the browser bundle incidentally.
 */

export * from './authorize';
export * from './firebase-app';
export * from './invitation-token';
export * from './permission';
export * from './resolve-tenant-context';
export * from './role-permissions';
export * from './secret-store';
export * from './session';
