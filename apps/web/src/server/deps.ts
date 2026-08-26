import 'server-only';

import { systemClock, uuidIdGenerator, type ServiceDeps } from '@pulseos/application';
import { createFirestoreRepositories } from '@pulseos/database';

/**
 * The composition root for server-side code.
 *
 * Route handlers resolve their dependencies here rather than importing
 * repositories directly, which keeps the wiring in one place and lets tests
 * substitute in-memory repositories for the whole graph.
 *
 * `server-only` makes importing this from a client component a build error —
 * the repositories use the Firebase Admin SDK, which bypasses Firestore
 * security rules.
 */

let deps: ServiceDeps | undefined;

export function getServiceDeps(): ServiceDeps {
  deps ??= {
    repos: createFirestoreRepositories(),
    clock: systemClock,
    ids: uuidIdGenerator,
  };

  return deps;
}
