/**
 * @pulseos/auth
 *
 * Authorization: the permission vocabulary, the role → permission matrix,
 * and the single `authorize()` entry point (§9).
 *
 * Tenant context resolution (verifying a Firebase token and loading the
 * membership) lands in a later task of Milestone 1.
 */

export * from './authorize';
export * from './permission';
export * from './role-permissions';
