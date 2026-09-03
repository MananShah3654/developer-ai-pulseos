import { describe, expect, it } from 'vitest';

import { createOutcome, isOutcomeResult } from '../outcome';

const NOW = new Date('2026-01-01T00:00:00.000Z');

describe('createOutcome', () => {
  it('records a business result, releaseId nullable', () => {
    const outcome = createOutcome({
      id: 'outcome_1',
      organizationId: 'org_1',
      workItemId: 'work_1',
      description: 'Sign-up conversion improved 4%.',
      result: 'POSITIVE',
      recordedByUserId: 'user_1',
      now: NOW,
    });

    expect(outcome.releaseId).toBeNull();
    expect(outcome.result).toBe('POSITIVE');
  });

  it('accepts an optional releaseId', () => {
    const outcome = createOutcome({
      id: 'outcome_2',
      organizationId: 'org_1',
      workItemId: 'work_1',
      releaseId: 'release_1',
      description: 'Shipped in 2.4.0.',
      result: 'NEUTRAL',
      recordedByUserId: 'user_1',
      now: NOW,
    });

    expect(outcome.releaseId).toBe('release_1');
  });
});

describe('isOutcomeResult', () => {
  it('accepts every declared result', () => {
    expect(isOutcomeResult('POSITIVE')).toBe(true);
    expect(isOutcomeResult('NEGATIVE')).toBe(true);
    expect(isOutcomeResult('NEUTRAL')).toBe(true);
    expect(isOutcomeResult('UNKNOWN')).toBe(true);
  });

  it('rejects anything else', () => {
    expect(isOutcomeResult('GREAT')).toBe(false);
    expect(isOutcomeResult(null)).toBe(false);
    expect(isOutcomeResult(42)).toBe(false);
  });
});
