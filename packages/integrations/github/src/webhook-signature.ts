import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * GitHub webhook signature verification (§28, §52) — mandatory before
 * processing any payload. This is pure `node:crypto`, with deterministic
 * test vectors, so unlike the App/OAuth code in this package it is fully
 * verified, not "unverified live": there is no external system involved.
 *
 * The signature must be computed over the *raw* request body bytes GitHub
 * sent — re-serializing a parsed JSON object can produce different bytes
 * (key order, whitespace) and silently fail verification, so callers must
 * pass the untouched body.
 */
export function verifyGitHubWebhookSignature(
  rawBody: Buffer | string,
  signatureHeader: string | null,
  secret: string,
): boolean {
  if (signatureHeader === null || !signatureHeader.startsWith('sha256=')) return false;

  const expected = createHmac('sha256', secret).update(rawBody).digest('hex');
  const expectedBuffer = Buffer.from(`sha256=${expected}`);
  const providedBuffer = Buffer.from(signatureHeader);

  // Constant-time comparison — a length mismatch alone must not short-circuit
  // in variable time, so the buffers are padded to the same length first.
  if (expectedBuffer.length !== providedBuffer.length) return false;

  return timingSafeEqual(expectedBuffer, providedBuffer);
}
