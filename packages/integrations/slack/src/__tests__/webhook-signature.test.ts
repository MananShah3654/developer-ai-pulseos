import { createHmac } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { verifySlackWebhookSignature } from '../webhook-signature';

/**
 * MILESTONE 18 REQUIRED TEST: real HMAC signature verification, tested as
 * an attack — the same "prove it rejects a forged or replayed request"
 * shape `webhook-signature.test.ts` (§29, GitHub) already established.
 */

const SECRET = 'my-signing-secret';

function sign(secret: string, timestamp: string, body: string): string {
  return `v0=${createHmac('sha256', secret).update(`v0:${timestamp}:${body}`).digest('hex')}`;
}

describe('verifySlackWebhookSignature', () => {
  it('accepts a correctly signed, fresh request', () => {
    const now = new Date('2026-01-01T00:00:00.000Z');
    const timestamp = String(Math.floor(now.getTime() / 1000));
    const body = JSON.stringify({ type: 'event_callback' });
    const signature = sign(SECRET, timestamp, body);

    expect(verifySlackWebhookSignature(SECRET, timestamp, body, signature, now)).toBe(true);
  });

  it('rejects a signature computed with the wrong secret', () => {
    const now = new Date('2026-01-01T00:00:00.000Z');
    const timestamp = String(Math.floor(now.getTime() / 1000));
    const body = JSON.stringify({ type: 'event_callback' });
    const signature = sign('wrong-secret', timestamp, body);

    expect(verifySlackWebhookSignature(SECRET, timestamp, body, signature, now)).toBe(false);
  });

  it('rejects a signature computed over a different body (tampered payload)', () => {
    const now = new Date('2026-01-01T00:00:00.000Z');
    const timestamp = String(Math.floor(now.getTime() / 1000));
    const signature = sign(SECRET, timestamp, JSON.stringify({ type: 'event_callback' }));

    expect(
      verifySlackWebhookSignature(SECRET, timestamp, JSON.stringify({ type: 'malicious' }), signature, now),
    ).toBe(false);
  });

  it('rejects a stale timestamp — real replay protection, not a formality', () => {
    const now = new Date('2026-01-01T00:00:00.000Z');
    const staleTimestamp = String(Math.floor(now.getTime() / 1000) - 10 * 60); // 10 minutes old
    const body = JSON.stringify({ type: 'event_callback' });
    const signature = sign(SECRET, staleTimestamp, body);

    expect(verifySlackWebhookSignature(SECRET, staleTimestamp, body, signature, now)).toBe(false);
  });

  it('rejects a malformed timestamp header', () => {
    const body = JSON.stringify({ type: 'event_callback' });
    const signature = sign(SECRET, 'not-a-number', body);

    expect(verifySlackWebhookSignature(SECRET, 'not-a-number', body, signature)).toBe(false);
  });

  it('rejects a signature of the wrong length rather than throwing', () => {
    const now = new Date('2026-01-01T00:00:00.000Z');
    const timestamp = String(Math.floor(now.getTime() / 1000));
    const body = JSON.stringify({ type: 'event_callback' });

    expect(() => verifySlackWebhookSignature(SECRET, timestamp, body, 'v0=short', now)).not.toThrow();
    expect(verifySlackWebhookSignature(SECRET, timestamp, body, 'v0=short', now)).toBe(false);
  });
});
