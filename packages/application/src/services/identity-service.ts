import type { VerifiedIdentity } from '@pulseos/auth';
import type { Repositories } from '@pulseos/database';
import { createUser, type User } from '@pulseos/domain';

import type { Clock, IdGenerator } from '../ports';

export interface ServiceDeps {
  readonly repos: Repositories;
  readonly clock: Clock;
  readonly ids: IdGenerator;
}

/**
 * Maps a verified Firebase identity onto a PulseOS user record, creating it on
 * first sign-in.
 *
 * The identity argument must come from a verified token or session cookie —
 * never from request data. This function does no verification of its own; it
 * trusts its caller to have done it, which is why it is not exported to route
 * handlers directly but used through the sign-in path.
 */
export async function ensureUserForIdentity(
  { repos, clock, ids }: ServiceDeps,
  identity: VerifiedIdentity,
): Promise<User> {
  const existing = await repos.users.findByAuthUid(identity.authUid);
  if (existing !== null) return existing;

  const user = createUser({
    id: ids.next('user'),
    authUid: identity.authUid,
    email: identity.email,
    ...(identity.displayName === null ? {} : { displayName: identity.displayName }),
    photoUrl: identity.photoUrl,
    now: clock.now(),
  });

  return repos.users.create(user);
}
