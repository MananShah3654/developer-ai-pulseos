import { beforeEach, describe, expect, it } from 'vitest';

import { InMemoryRateLimiter } from '../rate-limit/in-memory-rate-limiter';

/** MILESTONE 12 REQUIRED TEST: rate limiting (§52). */

describe('InMemoryRateLimiter', () => {
  let limiter: InMemoryRateLimiter;
  const start = new Date('2026-01-01T00:00:00.000Z');

  beforeEach(() => {
    limiter = new InMemoryRateLimiter();
  });

  it('allows requests up to the limit within a window', async () => {
    const first = await limiter.consume('org_1:ai.execute', 3, 60, start);
    const second = await limiter.consume('org_1:ai.execute', 3, 60, start);
    const third = await limiter.consume('org_1:ai.execute', 3, 60, start);

    expect(first).toEqual({ allowed: true, remaining: 2, resetAt: new Date(start.getTime() + 60_000) });
    expect(second.allowed).toBe(true);
    expect(second.remaining).toBe(1);
    expect(third.allowed).toBe(true);
    expect(third.remaining).toBe(0);
  });

  it('denies a request once the limit is exceeded, within the same window', async () => {
    await limiter.consume('org_1:ai.execute', 2, 60, start);
    await limiter.consume('org_1:ai.execute', 2, 60, start);

    const third = await limiter.consume('org_1:ai.execute', 2, 60, start);

    expect(third.allowed).toBe(false);
    expect(third.remaining).toBe(0);
  });

  it('resets once the window elapses', async () => {
    await limiter.consume('org_1:ai.execute', 1, 60, start);
    const denied = await limiter.consume('org_1:ai.execute', 1, 60, new Date(start.getTime() + 30_000));
    expect(denied.allowed).toBe(false);

    const afterWindow = await limiter.consume('org_1:ai.execute', 1, 60, new Date(start.getTime() + 60_000));
    expect(afterWindow.allowed).toBe(true);
    expect(afterWindow.remaining).toBe(0);
  });

  it('tracks separate keys independently', async () => {
    await limiter.consume('org_1:ai.execute', 1, 60, start);
    const otherOrg = await limiter.consume('org_2:ai.execute', 1, 60, start);
    const otherCategory = await limiter.consume('org_1:write', 1, 60, start);

    expect(otherOrg.allowed).toBe(true);
    expect(otherCategory.allowed).toBe(true);
  });
});
