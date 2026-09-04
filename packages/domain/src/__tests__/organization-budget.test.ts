import { describe, expect, it } from 'vitest';

import { isOrganizationBudgetExceeded, setOrganizationBudget } from '../organization-budget';

const NOW = new Date('2026-01-01T00:00:00.000Z');

describe('setOrganizationBudget', () => {
  it('accepts a null cap — no limit', () => {
    const budget = setOrganizationBudget({
      id: 'org_1',
      organizationId: 'org_1',
      maxRequestsPerMonth: null,
      now: NOW,
    });
    expect(budget.maxRequestsPerMonth).toBeNull();
  });
});

describe('isOrganizationBudgetExceeded', () => {
  it('is never exceeded with no budget configured', () => {
    expect(isOrganizationBudgetExceeded(null, 999_999)).toBe(false);
  });

  it('is never exceeded when the cap is null (unlimited)', () => {
    const budget = setOrganizationBudget({ id: 'org_1', organizationId: 'org_1', maxRequestsPerMonth: null, now: NOW });
    expect(isOrganizationBudgetExceeded(budget, 999_999)).toBe(false);
  });

  it('is exceeded once usage reaches the cap (hard-stop, not one-past)', () => {
    const budget = setOrganizationBudget({ id: 'org_1', organizationId: 'org_1', maxRequestsPerMonth: 100, now: NOW });
    expect(isOrganizationBudgetExceeded(budget, 99)).toBe(false);
    expect(isOrganizationBudgetExceeded(budget, 100)).toBe(true);
    expect(isOrganizationBudgetExceeded(budget, 101)).toBe(true);
  });
});
