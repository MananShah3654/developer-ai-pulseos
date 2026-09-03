import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Slack's Events API request-signing scheme (§79) — real, pure crypto, no
 * external system needed to verify, the same category as
 * `verifyGitHubWebhookSignature` (§29): `v0:<timestamp>:<raw body>` HMAC-SHA256
 * with the app's signing secret, compared timing-safely against the
 * `X-Slack-Signature` header. The 5-minute timestamp window is real replay
 * protection, not a formality — an old, intercepted signature+body pair
 * stops being replayable once it expires.
 */

const MAX_CLOCK_SKEW_SECONDS = 5 * 60;

export function verifySlackWebhookSignature(
  signingSecret: string,
  timestampHeader: string,
  rawBody: string,
  signatureHeader: string,
  now: Date = new Date(),
): boolean {
  const timestamp = Number(timestampHeader);
  if (!Number.isFinite(timestamp)) return false;

  const skewSeconds = Math.abs(now.getTime() / 1000 - timestamp);
  if (skewSeconds > MAX_CLOCK_SKEW_SECONDS) return false;

  const baseString = `v0:${timestampHeader}:${rawBody}`;
  const expectedSignature = `v0=${createHmac('sha256', signingSecret).update(baseString).digest('hex')}`;

  const expectedBuffer = Buffer.from(expectedSignature);
  const providedBuffer = Buffer.from(signatureHeader);

  return expectedBuffer.length === providedBuffer.length && timingSafeEqual(expectedBuffer, providedBuffer);
}
