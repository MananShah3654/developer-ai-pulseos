/**
 * Test stub for the `server-only` package.
 *
 * Its real entry point throws unless resolved through the `react-server`
 * condition, which Vitest does not apply. The guard that matters is the one
 * Next enforces at build time — importing a server module from a client
 * component is still a build error. This only unblocks unit tests.
 */
export {};
