import { isEmulated } from '@pulseos/auth';

import { getFirestoreDb } from '../firestore/firestore-client';
import { FirestoreRateLimiter } from './firestore-rate-limiter';
import { InMemoryRateLimiter } from './in-memory-rate-limiter';
import type { RateLimiter } from './rate-limiter';

/**
 * Picks the real, cross-instance Firestore limiter or the labelled
 * single-process one — the same emulator-detection `getObjectStorage` uses.
 * Local development and tests never need cross-instance correctness, so the
 * in-memory limiter is what actually runs here.
 */
export function getRateLimiter(): RateLimiter {
  if (isEmulated()) return new InMemoryRateLimiter();

  return new FirestoreRateLimiter(getFirestoreDb());
}
