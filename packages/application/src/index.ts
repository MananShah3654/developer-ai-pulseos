/**
 * @pulseos/application
 *
 * Application services: the layer route handlers call (§47).
 *
 * Every tenant-scoped service takes a TenantContext and calls authorize()
 * before touching a repository. Route handlers must not reach past this layer
 * into @pulseos/database.
 */

export * from './ports';
export * from './services';
