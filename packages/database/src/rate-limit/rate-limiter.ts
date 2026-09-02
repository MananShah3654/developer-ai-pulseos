/**
 * Rate limiting (§52, §55, Milestone 12) — fixed-window counters keyed by an
 * arbitrary string (typically `${organizationId}:${category}`).
 *
 * A generic `key`/`limit`/`windowSeconds` contract rather than a
 * tenant-scoped repository: the caller decides what "one bucket" means
 * (per-organization, per-user, per-IP for pre-tenant routes), and the
 * limiter itself only ever counts and resets — it has no opinion about
 * tenancy.
 */
export interface RateLimitResult {
  readonly allowed: boolean;
  /** Requests left in the current window, floored at 0 once exceeded. */
  readonly remaining: number;
  readonly resetAt: Date;
}

export interface RateLimiter {
  /** Records one attempt against `key` and reports whether it is within `limit` for the current `windowSeconds` window. */
  consume(key: string, limit: number, windowSeconds: number, now: Date): Promise<RateLimitResult>;
}
