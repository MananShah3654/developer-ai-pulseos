import { describe, expect, it } from 'vitest';

import { containsLikelySecret, redactSecrets, truncate } from '../redact';

describe('redactSecrets', () => {
  it('replaces a known secret value wherever it appears', () => {
    const text = 'Authorization: Bearer ghs_abcdefghijklmnopqrstuvwxyz012345';
    const redacted = redactSecrets(text, ['ghs_abcdefghijklmnopqrstuvwxyz012345']);
    expect(redacted).not.toContain('ghs_abcdefghijklmnopqrstuvwxyz012345');
    expect(redacted).toContain('[REDACTED]');
  });

  it('redacts generic secret-shaped patterns even when not passed as a known secret', () => {
    const text = 'token=ghp_1234567890ABCDEFghij1234567890ABCDEF';
    const redacted = redactSecrets(text, []);
    expect(redacted).not.toContain('ghp_1234567890ABCDEFghij1234567890ABCDEF');
  });

  it('redacts a PEM private key block', () => {
    const text = '-----BEGIN RSA PRIVATE KEY-----\nMIIBOgIBAAJBAK...\n-----END RSA PRIVATE KEY-----';
    const redacted = redactSecrets(text, []);
    expect(redacted).not.toContain('MIIBOgIBAAJBAK');
  });

  it('leaves ordinary output untouched', () => {
    const text = 'Cloning into workspace...\ndone.';
    expect(redactSecrets(text, [])).toBe(text);
  });

  it('is safe to call twice in a row (stateless across calls)', () => {
    const text = 'token=ghp_1234567890ABCDEFghij1234567890ABCDEF and again ghp_1234567890ABCDEFghij1234567890ABCDEF';
    const first = redactSecrets(text, []);
    const second = redactSecrets(text, []);
    expect(first).toBe(second);
    expect(first).not.toContain('ghp_');
  });
});

describe('containsLikelySecret', () => {
  it('flags secret-shaped content before it is ever written to disk', () => {
    expect(containsLikelySecret('AKIAABCDEFGHIJKLMNOP')).toBe(true);
    expect(containsLikelySecret('sk-abcdefghijklmnopqrstuvwx')).toBe(true);
  });

  it('does not flag ordinary file content', () => {
    expect(containsLikelySecret('# Notes\n\nJust a regular markdown file.')).toBe(false);
  });
});

describe('truncate', () => {
  it('leaves short text unchanged', () => {
    expect(truncate('hello', 100)).toBe('hello');
  });

  it('truncates long text and notes how much was cut', () => {
    const long = 'x'.repeat(200);
    const result = truncate(long, 50);
    expect(result.startsWith('x'.repeat(50))).toBe(true);
    expect(result).toContain('truncated 150 chars');
  });
});
