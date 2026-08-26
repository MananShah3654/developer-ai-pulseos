import 'server-only';

import type { ServiceDeps, WorkServiceDeps } from '@pulseos/application';
import { systemClock, uuidIdGenerator } from '@pulseos/application';
import { createFirestoreRepositories, createFirestoreWorkRepositories } from '@pulseos/database';

/**
 * The composition root for server-side code.
 *
 * Route handlers resolve their dependencies here rather than importing
 * repositories directly, which keeps the wiring in one place and lets tests
 * substitute in-memory repositories for the whole graph.
 *
 * The returned object satisfies both ServiceDeps (identity) and
 * WorkServiceDeps (work system) structurally, so a handler can pass it to
 * either without knowing which repositories a given service reaches for.
 *
 * `server-only` makes importing this from a client component a build error —
 * the repositories use the Firebase Admin SDK, which bypasses Firestore
 * security rules.
 */

export type AppDeps = ServiceDeps & WorkServiceDeps;

let deps: AppDeps | undefined;

export function getServiceDeps(): AppDeps {
  deps ??= {
    repos: createFirestoreRepositories(),
    work: createFirestoreWorkRepositories(),
    clock: systemClock,
    ids: uuidIdGenerator,
  };

  return deps;
}
