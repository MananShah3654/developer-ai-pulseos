import type { RateLimiter, RateLimitResult } from './rate-limiter';

interface Window {
  windowStart: number;
  count: number;
}

/**
 * Single-process fixed-window counter — what actually runs in local
 * development and in tests. Correct within one process; a real multi-instance
 * Cloud Run deployment needs `FirestoreRateLimiter`'s shared counter instead,
 * the same local-vs-real split every other adapter in this codebase makes
 * (`LocalDiskObjectStorage`/`GcsObjectStorage`, `MockJiraService`/
 * `JiraCloudService`).
 */
export class InMemoryRateLimiter implements RateLimiter {
  private readonly windows = new Map<string, Window>();

  async consume(key: string, limit: number, windowSeconds: number, now: Date): Promise<RateLimitResult> {
    const nowMs = now.getTime();
    const windowMs = windowSeconds * 1000;

    const existing = this.windows.get(key);
    const windowStart =
      existing !== undefined && nowMs - existing.windowStart < windowMs ? existing.windowStart : nowMs;
    const count = (windowStart === existing?.windowStart ? existing.count : 0) + 1;

    this.windows.set(key, { windowStart, count });

    return {
      allowed: count <= limit,
      remaining: Math.max(0, limit - count),
      resetAt: new Date(windowStart + windowMs),
    };
  }

  /** Test hook. */
  reset(): void {
    this.windows.clear();
  }
}
