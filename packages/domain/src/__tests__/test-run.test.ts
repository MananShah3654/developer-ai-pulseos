import { describe, expect, it } from 'vitest';

import { createTestRun } from '../test-run';

const NOW = new Date('2026-01-01T00:00:00.000Z');

describe('createTestRun', () => {
  it('records a real QA verdict', () => {
    const run = createTestRun({
      id: 'testrun_1',
      organizationId: 'org_1',
      workItemId: 'work_1',
      result: 'PASSED',
      testedByUserId: 'user_1',
      now: NOW,
    });

    expect(run.result).toBe('PASSED');
    expect(run.notes).toBeNull();
    expect(run.occurredAt).toEqual(NOW);
  });

  it('accepts optional notes', () => {
    const run = createTestRun({
      id: 'testrun_2',
      organizationId: 'org_1',
      workItemId: 'work_1',
      result: 'FAILED',
      notes: 'Login redirect loops on Safari.',
      testedByUserId: 'user_1',
      now: NOW,
    });

    expect(run.notes).toBe('Login redirect loops on Safari.');
  });
});
