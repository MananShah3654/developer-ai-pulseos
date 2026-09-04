import 'server-only';

import type { TenantContext } from '@pulseos/domain';
import { rateLimitedError } from '@pulseos/shared';

import { getServiceDeps } from './deps';

/**
 * Rate limiting for write endpoints and AI-triggered external actions (§52,
 * §55, Milestone 12). Keyed per-organization, not per-user: a noisy member
 * should not exhaust every other member's budget within the same org, but
 * one tenant's usage never affects another's (§7).
 *
 * Presets are deliberately conservative rather than tuned against real
 * traffic, which does not exist yet in this environment — the honest floor,
 * not a guess dressed up as a measurement.
 */
export const RATE_LIMITS = {
  /** AI-triggered external actions: propose flows, QA report/suggest, ask-AI. */
  AI_ACTION: { limit: 20, windowSeconds: 60 },
  /** Plain writes: work items, projects, members, invitations. */
  WRITE: { limit: 60, windowSeconds: 60 },
  /** Session-cookie exchange (§81, Milestone 20) — keyed by client IP, not organization: there is no authenticated tenant yet at this point. */
  AUTH: { limit: 10, windowSeconds: 60 },
  /** Inbound webhook deliveries (§81) — keyed by the resolved source (e.g. a GitHub repository's full name), independent of the AI/write budgets those categories already meter. */
  WEBHOOK: { limit: 120, windowSeconds: 60 },
} as const;

export type RateLimitCategory = keyof typeof RATE_LIMITS;

async function consumeOrThrow(key: string, category: RateLimitCategory): Promise<void> {
  const deps = getServiceDeps();
  const { limit, windowSeconds } = RATE_LIMITS[category];

  const result = await deps.rateLimiter.consume(key, limit, windowSeconds, deps.clock.now());

  if (!result.allowed) {
    throw rateLimitedError(`Rate limit exceeded for ${category}`, {
      code: 'rate_limit.exceeded',
      userMessage: 'Too many requests — please wait a moment and try again.',
      details: { category, resetAt: result.resetAt.toISOString() },
    });
  }
}

/**
 * Throws `RATE_LIMITED` (429) once `ctx`'s organization exceeds `category`'s
 * budget for the current window. Call this after `requireTenantContext` (it
 * needs a real, authorized `ctx`) and before the action it protects.
 */
export async function enforceRateLimit(ctx: TenantContext, category: RateLimitCategory): Promise<void> {
  await consumeOrThrow(`${ctx.organizationId}:${category}`, category);
}

/**
 * The `AUTH`/`WEBHOOK` variant — for precontext routes with no
 * `TenantContext` yet (the same `@precontext` category §7/§29 already
 * document for the handful of lookups that legitimately run before one
 * exists). `key` is caller-supplied: a client IP for sign-in, a resolved
 * webhook source for deliveries.
 */
export async function enforceRateLimitByKey(
  key: string,
  category: 'AUTH' | 'WEBHOOK',
): Promise<void> {
  await consumeOrThrow(`${category}:${key}`, category);
}
