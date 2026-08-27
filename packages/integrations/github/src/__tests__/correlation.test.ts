import { describe, expect, it } from 'vitest';

import { extractJiraKeys } from '../correlation';

describe('extractJiraKeys', () => {
  it('finds a key in a branch name', () => {
    expect(extractJiraKeys('feature/JHAX-482-refund')).toEqual(['JHAX-482']);
  });

  it('finds a key in a commit-style message', () => {
    expect(extractJiraKeys('JHAX-482 Handle partial refund validation')).toEqual(['JHAX-482']);
  });

  it('finds a key with a dash separator', () => {
    expect(extractJiraKeys('JHAX-482 - Refund processing')).toEqual(['JHAX-482']);
  });

  it('dedupes across multiple text sources', () => {
    expect(
      extractJiraKeys('feature/JHAX-482-refund', 'JHAX-482 title', 'body mentions JHAX-482 again'),
    ).toEqual(['JHAX-482']);
  });

  it('finds multiple distinct keys', () => {
    expect(extractJiraKeys('Fixes JHAX-482 and JHAX-500')).toEqual(['JHAX-482', 'JHAX-500']);
  });

  it('ignores null/undefined sources', () => {
    expect(extractJiraKeys(null, undefined, 'JHAX-482')).toEqual(['JHAX-482']);
  });

  it('finds nothing in ordinary text', () => {
    expect(extractJiraKeys('fix the login bug', 'no key here')).toEqual([]);
  });

  it('does not match a lowercase key', () => {
    expect(extractJiraKeys('jhax-482 lowercase')).toEqual([]);
  });
});
