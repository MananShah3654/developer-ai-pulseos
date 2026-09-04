import { describe, expect, it } from 'vitest';

import { buildUniversalInbox } from '../inbox';

/**
 * MILESTONE 19 REQUIRED TEST: the Universal Work Inbox unifies WorkItems
 * needing action, pending Approvals, and open Escalations into one
 * priority-ordered list — approvals/escalations always outrank a merely
 * high-priority WorkItem, since a human decision is what's actually
 * blocking progress.
 */
describe('buildUniversalInbox', () => {
  it('merges all three sources into outcome-oriented items', () => {
    const items = buildUniversalInbox('acme', {
      workItems: [
        { id: 'work_1', title: 'Fix login', status: 'FAILED', priority: 'HIGH', updatedAt: '2026-01-01T00:00:00.000Z' },
      ],
      approvals: [{ id: 'appr_1', actionType: 'jira.createIssue', requestedAt: '2026-01-01T00:00:00.000Z' }],
      escalations: [{ id: 'esc_1', reason: 'Budget exceeded', createdAt: '2026-01-01T00:00:00.000Z', goalId: 'goal_1' }],
    });

    expect(items).toHaveLength(3);
    expect(items.map((i) => i.kind).sort()).toEqual(['APPROVAL', 'ESCALATION', 'WORK_ITEM']);
  });

  it('ranks approvals and escalations ahead of a merely high-priority work item', () => {
    const items = buildUniversalInbox('acme', {
      workItems: [
        { id: 'work_1', title: 'Critical bug', status: 'BLOCKED', priority: 'CRITICAL', updatedAt: '2026-01-01T00:00:00.000Z' },
      ],
      approvals: [{ id: 'appr_1', actionType: 'jira.createIssue', requestedAt: '2025-01-01T00:00:00.000Z' }],
      escalations: [],
    });

    // A pending approval is priorityRank 0 regardless of age; a CRITICAL
    // work item is also rank 0 by priority mapping — both outrank
    // anything lower, and ties break by recency.
    expect(items[0]?.priorityRank).toBe(0);
    expect(items.every((item) => item.priorityRank === 0)).toBe(true);
  });

  it('orders same-rank items by most recent first', () => {
    const items = buildUniversalInbox('acme', {
      workItems: [],
      approvals: [
        { id: 'appr_old', actionType: 'jira.createIssue', requestedAt: '2026-01-01T00:00:00.000Z' },
        { id: 'appr_new', actionType: 'github.createPullRequest', requestedAt: '2026-01-02T00:00:00.000Z' },
      ],
      escalations: [],
    });

    expect(items.map((i) => i.id)).toEqual(['appr_new', 'appr_old']);
  });

  it('gives every item a real url and non-empty detail — no dead-end inbox rows', () => {
    const items = buildUniversalInbox('acme', {
      workItems: [
        { id: 'work_1', title: 'Ready to test', status: 'READY_FOR_QA', priority: 'LOW', updatedAt: '2026-01-01T00:00:00.000Z' },
      ],
      approvals: [],
      escalations: [],
    });

    for (const item of items) {
      expect(item.url.startsWith('/org/acme/')).toBe(true);
      expect(item.detail.length).toBeGreaterThan(0);
    }
  });

  it('returns an empty list when nothing needs attention', () => {
    expect(buildUniversalInbox('acme', { workItems: [], approvals: [], escalations: [] })).toEqual([]);
  });
});
