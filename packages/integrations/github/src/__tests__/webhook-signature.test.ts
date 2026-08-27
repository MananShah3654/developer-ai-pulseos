import { createHmac } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { verifyGitHubWebhookSignature } from '../webhook-signature';

const SECRET = 'test-webhook-secret';

function sign(body: string, secret = SECRET): string {
  return `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`;
}

describe('verifyGitHubWebhookSignature', () => {
  it('accepts a correctly signed payload', () => {
    const body = JSON.stringify({ action: 'opened' });

    expect(verifyGitHubWebhookSignature(body, sign(body), SECRET)).toBe(true);
  });

  it('rejects a payload signed with the wrong secret', () => {
    const body = JSON.stringify({ action: 'opened' });

    expect(verifyGitHubWebhookSignature(body, sign(body, 'wrong-secret'), SECRET)).toBe(false);
  });

  it('rejects a tampered payload even with a validly-formed signature', () => {
    const original = JSON.stringify({ action: 'opened' });
    const tampered = JSON.stringify({ action: 'closed' });

    expect(verifyGitHubWebhookSignature(tampered, sign(original), SECRET)).toBe(false);
  });

  it('rejects a missing signature header', () => {
    expect(verifyGitHubWebhookSignature('{}', null, SECRET)).toBe(false);
  });

  it('rejects a signature missing the sha256= prefix', () => {
    const body = '{}';
    const rawHex = createHmac('sha256', SECRET).update(body).digest('hex');

    expect(verifyGitHubWebhookSignature(body, rawHex, SECRET)).toBe(false);
  });
});
