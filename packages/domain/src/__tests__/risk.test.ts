import { describe, expect, it } from 'vitest';

import {
  assessWorkItemRisk,
  buildAttentionInbox,
  computeTeamWorkload,
  DEFAULT_RISK_THRESHOLDS,
  summarizeProjectRisk,
} from '../risk';
import { createWorkItem, type WorkItem } from '../work-item';

const NOW = new Date('2026-06-15T12:00:00.000Z');

function hoursAgo(hours: number): Date {
  return new Date(NOW.getTime() - hours * 60 * 60 * 1000);
}

function hoursFromNow(hours: number): Date {
  return new Date(NOW.getTime() + hours * 60 * 60 * 1000);
}

let counter = 0;

function item(overrides: Partial<WorkItem> = {}): WorkItem {
  counter += 1;

  const base = createWorkItem({
    id: `work_${counter}`,
    organizationId: 'org_a',
    projectId: overrides.projectId ?? 'proj_1',
    type: 'TASK',
    title: 'Some work',
    priority: overrides.priority ?? 'MEDIUM',
    dueAt: overrides.dueAt,
    assigneeId: overrides.assigneeId,
    now: overrides.createdAt ?? hoursAgo(72),
  });

  return { ...base, ...overrides, updatedAt: overrides.updatedAt ?? base.updatedAt };
}

describe('assessWorkItemRisk', () => {
  it('is ON_TRACK with no reasons for a terminal item, regardless of other signals', () => {
    const done = item({ status: 'DONE', priority: 'CRITICAL', dueAt: hoursAgo(100) });

    expect(assessWorkItemRisk(done, NOW)).toEqual({
      workItemId: done.id,
      level: 'ON_TRACK',
      reasons: [],
    });
  });

  it('is ON_TRACK for an in-progress item with no due date and no blocker', () => {
    const inProgress = item({ status: 'IN_PROGRESS' });

    const result = assessWorkItemRisk(inProgress, NOW);

    expect(result.level).toBe('ON_TRACK');
    expect(result.reasons).toEqual([]);
  });

  it('flags a freshly blocked item as AT_RISK, not yet ESCALATE', () => {
    const blocked = item({ status: 'BLOCKED', updatedAt: hoursAgo(2) });

    const result = assessWorkItemRisk(blocked, NOW);

    expect(result.level).toBe('AT_RISK');
    expect(result.reasons).toEqual(['Blocked for 2h']);
  });

  it('escalates a blocker aged past the threshold', () => {
    const blocked = item({
      status: 'BLOCKED',
      updatedAt: hoursAgo(DEFAULT_RISK_THRESHOLDS.blockerEscalationHours + 5),
    });

    const result = assessWorkItemRisk(blocked, NOW);

    expect(result.level).toBe('ESCALATE');
    expect(result.reasons[0]).toContain('Blocked for');
  });

  it('escalates a past-due item', () => {
    const overdue = item({ status: 'IN_PROGRESS', dueAt: hoursAgo(10) });

    const result = assessWorkItemRisk(overdue, NOW);

    expect(result.level).toBe('ESCALATE');
    expect(result.reasons).toEqual(['Past due by 10h']);
  });

  it('flags AT_RISK for a due-soon item that is not yet overdue', () => {
    const dueSoon = item({ status: 'TODO', dueAt: hoursFromNow(10) });

    const result = assessWorkItemRisk(dueSoon, NOW);

    expect(result.level).toBe('AT_RISK');
    expect(result.reasons).toEqual(['Due within 10h']);
  });

  it('flags a critical item that has not been started', () => {
    const criticalBacklog = item({ status: 'BACKLOG', priority: 'CRITICAL' });

    const result = assessWorkItemRisk(criticalBacklog, NOW);

    expect(result.level).toBe('AT_RISK');
    expect(result.reasons).toEqual(['Critical priority with no work started']);
  });

  it('does not flag a critical item that is already in progress with no due date', () => {
    const criticalInProgress = item({ status: 'IN_PROGRESS', priority: 'CRITICAL' });

    expect(assessWorkItemRisk(criticalInProgress, NOW).level).toBe('ON_TRACK');
  });

  it('combines reasons and takes the worst level when multiple signals fire', () => {
    const both = item({ status: 'BLOCKED', updatedAt: hoursAgo(1), dueAt: hoursAgo(5) });

    const result = assessWorkItemRisk(both, NOW);

    expect(result.level).toBe('ESCALATE');
    expect(result.reasons).toEqual(['Blocked for 1h', 'Past due by 5h']);
  });
});

describe('summarizeProjectRisk', () => {
  it('rolls per-item risk up to a project level and ignores other projects', () => {
    const items = [
      item({ projectId: 'proj_1', status: 'BLOCKED', updatedAt: hoursAgo(1) }),
      item({ projectId: 'proj_1', status: 'IN_PROGRESS' }),
      item({ projectId: 'proj_2', status: 'BLOCKED', updatedAt: hoursAgo(48) }),
    ];

    const summary = summarizeProjectRisk('proj_1', items, NOW);

    expect(summary.level).toBe('AT_RISK');
    expect(summary.atRiskCount).toBe(1);
    expect(summary.escalateCount).toBe(0);
  });

  it('reports ON_TRACK for a project with no at-risk items', () => {
    const items = [item({ projectId: 'proj_1', status: 'IN_PROGRESS' })];

    expect(summarizeProjectRisk('proj_1', items, NOW).level).toBe('ON_TRACK');
  });
});

describe('buildAttentionInbox', () => {
  it('places an escalated item in NEEDS_ACTION', () => {
    const escalated = item({ status: 'BLOCKED', updatedAt: hoursAgo(30) });

    const inbox = buildAttentionInbox([escalated], NOW);

    expect(inbox).toEqual([
      {
        workItemId: escalated.id,
        category: 'NEEDS_ACTION',
        headline: escalated.title,
        detail: expect.stringContaining('Blocked for'),
      },
    ]);
  });

  it('places an in-review item in WAITING', () => {
    const reviewing = item({ status: 'IN_REVIEW' });

    const inbox = buildAttentionInbox([reviewing], NOW);

    expect(inbox).toEqual([
      {
        workItemId: reviewing.id,
        category: 'WAITING',
        headline: reviewing.title,
        detail: 'Waiting on review',
      },
    ]);
  });

  it('places a recently completed item in FYI and drops an old one', () => {
    const recentlyDone = item({ status: 'DONE', updatedAt: hoursAgo(2) });
    const longDone = item({ status: 'DONE', updatedAt: hoursAgo(200) });

    const inbox = buildAttentionInbox([recentlyDone, longDone], NOW);

    expect(inbox).toEqual([
      {
        workItemId: recentlyDone.id,
        category: 'FYI',
        headline: recentlyDone.title,
        detail: 'Completed',
      },
    ]);
  });

  it('never places the same item in more than one section', () => {
    // Escalated AND blocked long enough that it also looks "waiting" would be
    // a bug if both fired; BLOCKED never overlaps WAITING_STATUSES, so this
    // guards the invariant structurally rather than by construction alone.
    const escalated = item({ status: 'BLOCKED', updatedAt: hoursAgo(48) });

    const inbox = buildAttentionInbox([escalated], NOW);

    expect(inbox.filter((entry) => entry.workItemId === escalated.id)).toHaveLength(1);
  });

  it('sorts NEEDS_ACTION before WAITING before FYI', () => {
    const fyi = item({ status: 'DONE', updatedAt: hoursAgo(1) });
    const waiting = item({ status: 'READY_FOR_QA' });
    const needsAction = item({ status: 'BLOCKED', updatedAt: hoursAgo(48) });

    const inbox = buildAttentionInbox([fyi, waiting, needsAction], NOW);

    expect(inbox.map((entry) => entry.category)).toEqual(['NEEDS_ACTION', 'WAITING', 'FYI']);
  });
});

describe('computeTeamWorkload', () => {
  it('counts active, blocked, and overdue items per assignee, skipping unassigned and terminal work', () => {
    const items = [
      item({ assigneeId: 'user_a', status: 'IN_PROGRESS' }),
      item({ assigneeId: 'user_a', status: 'BLOCKED', updatedAt: hoursAgo(1) }),
      item({ assigneeId: 'user_a', status: 'TODO', dueAt: hoursAgo(5) }),
      item({ assigneeId: 'user_b', status: 'DONE' }),
      item({ assigneeId: null, status: 'TODO' }),
    ];

    const workload = computeTeamWorkload(items, NOW, 2);

    expect(workload).toEqual([
      { userId: 'user_a', activeItems: 3, blockedItems: 1, overdueItems: 1, overloaded: true },
    ]);
  });

  it('flags overloaded only past the threshold', () => {
    const items = [
      item({ assigneeId: 'user_a', status: 'TODO' }),
      item({ assigneeId: 'user_a', status: 'TODO' }),
    ];

    expect(computeTeamWorkload(items, NOW, 2)[0]?.overloaded).toBe(false);
    expect(computeTeamWorkload(items, NOW, 1)[0]?.overloaded).toBe(true);
  });
});
