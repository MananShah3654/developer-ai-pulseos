import { FieldValue, type Firestore, Timestamp } from 'firebase-admin/firestore';

import { RATE_LIMIT_COLLECTIONS } from '../firestore/firestore-client';
import type { RateLimiter, RateLimitResult } from './rate-limiter';

/**
 * Firestore-backed fixed-window counter — the real adapter, correct across
 * every Cloud Run instance since the count lives in one shared document, not
 * per-process memory.
 *
 * A Firestore document is the lock (`tx.get` inside `runTransaction`), the
 * same pattern `firestore-repositories.ts` already uses for slug uniqueness:
 * a transactional query does not prevent a concurrent write, but a
 * transactional document read does.
 */
export class FirestoreRateLimiter implements RateLimiter {
  constructor(private readonly db: Firestore) {}

  async consume(key: string, limit: number, windowSeconds: number, now: Date): Promise<RateLimitResult> {
    const ref = this.db.collection(RATE_LIMIT_COLLECTIONS.rateLimits).doc(encodeKey(key));
    const windowMs = windowSeconds * 1000;
    const nowMs = now.getTime();

    const result = await this.db.runTransaction(async (tx) => {
      const snapshot = await tx.get(ref);
      const data = snapshot.data() as { windowStart?: Timestamp; count?: number } | undefined;
      const previousWindowStartMs = data?.windowStart?.toMillis();

      const isNewWindow = previousWindowStartMs === undefined || nowMs - previousWindowStartMs >= windowMs;
      const windowStartMs = isNewWindow ? nowMs : previousWindowStartMs;
      const count = isNewWindow ? 1 : (data?.count ?? 0) + 1;

      if (isNewWindow) {
        tx.set(ref, { windowStart: Timestamp.fromMillis(windowStartMs), count });
      } else {
        tx.update(ref, { count: FieldValue.increment(1) });
      }

      return { windowStartMs, count };
    });

    return {
      allowed: result.count <= limit,
      remaining: Math.max(0, limit - result.count),
      resetAt: new Date(result.windowStartMs + windowMs),
    };
  }
}

/** Firestore document ids may not contain `/` — a rate-limit key like `org_1:ai.execute` is otherwise safe, but this stays defensive. */
function encodeKey(key: string): string {
  return encodeURIComponent(key);
}
