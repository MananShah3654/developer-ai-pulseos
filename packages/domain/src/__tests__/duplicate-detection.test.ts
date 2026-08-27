import { describe, expect, it } from 'vitest';

import { findDuplicateCandidates, titleSimilarity } from '../duplicate-detection';

describe('titleSimilarity', () => {
  it('is 1 for identical titles', () => {
    expect(titleSimilarity('Partial refund support', 'Partial refund support')).toBe(1);
  });

  it('is 0 for titles sharing no meaningful tokens', () => {
    expect(titleSimilarity('Partial refund support', 'Upgrade the CI runner')).toBe(0);
  });

  it('is higher for titles sharing more tokens', () => {
    const closer = titleSimilarity(
      'Support partial refunds in the dashboard',
      'Partial refund support',
    );
    const further = titleSimilarity(
      'Support partial refunds in the dashboard',
      'Refund the customer',
    );

    expect(closer).toBeGreaterThan(further);
  });

  it('ignores case and punctuation', () => {
    expect(titleSimilarity('Refund Processing!', 'refund processing')).toBe(1);
  });
});

describe('findDuplicateCandidates', () => {
  it('ranks a near-identical title HIGH and an unrelated one is excluded', () => {
    const candidates = findDuplicateCandidates('Add refund endpoint', [
      { source: 'INTERNAL_WORK_ITEM', id: 'work_1', title: 'Add refund endpoint to API' },
      { source: 'JIRA_ISSUE', id: 'JHAX-1', title: 'Upgrade payment SDK to v4' },
    ]);

    expect(candidates).toHaveLength(1);
    expect(candidates[0]?.id).toBe('work_1');
    expect(candidates[0]?.confidence).toBe('HIGH');
  });

  it('sorts strongest match first', () => {
    const candidates = findDuplicateCandidates('Partial refund support', [
      { source: 'INTERNAL_WORK_ITEM', id: 'work_low', title: 'Refund reconciliation report' },
      { source: 'INTERNAL_WORK_ITEM', id: 'work_high', title: 'Support partial refunds' },
    ]);

    expect(candidates.map((c) => c.id)).toEqual(['work_high', 'work_low']);
  });

  it('returns nothing when there is no overlap at all', () => {
    const candidates = findDuplicateCandidates('Add refund endpoint', [
      { source: 'JIRA_ISSUE', id: 'JHAX-9', title: 'Document the onboarding flow' },
    ]);

    expect(candidates).toEqual([]);
  });
});
