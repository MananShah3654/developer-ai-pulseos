import { describe, expect, it } from 'vitest';

import { rankWorkItemsForDeveloper } from '../priority';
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
    projectId: 'proj_1',
    type: 'TASK',
    title: overrides.title ?? `Item ${counter}`,
    priority: overrides.priority ?? 'MEDIUM',
    dueAt: overrides.dueAt,
    now: overrides.createdAt ?? hoursAgo(72),
  });

  return { ...base, ...overrides, updatedAt: overrides.updatedAt ?? base.updatedAt };
}

function rankOf(recommendations: ReturnType<typeof rankWorkItemsForDeveloper>, workItemId: string) {
  return recommendations.find((r) => r.workItemId === workItemId)?.rank;
}

describe('rankWorkItemsForDeveloper', () => {
  it('ranks a critical item due today above a low-priority backlog item', () => {
    const urgent = item({ status: 'IN_PROGRESS', priority: 'CRITICAL', dueAt: hoursFromNow(4) });
    const backlog = item({ status: 'BACKLOG', priority: 'LOW' });

    const ranked = rankWorkItemsForDeveloper([backlog, urgent], NOW);

    expect(rankOf(ranked, urgent.id)).toBe(1);
    expect(rankOf(ranked, backlog.id)).toBe(2);
  });

  it('gives the top item human-readable reasons, not a bare score', () => {
    const urgent = item({ status: 'IN_PROGRESS', priority: 'CRITICAL', dueAt: hoursFromNow(4) });

    const [top] = rankWorkItemsForDeveloper([urgent], NOW);

    expect(top?.reasons).toEqual(
      expect.arrayContaining(['Critical priority', 'Due today', 'Already in progress']),
    );
  });

  it('drops terminal items entirely', () => {
    const done = item({ status: 'DONE', priority: 'CRITICAL' });
    const cancelled = item({ status: 'CANCELLED', priority: 'CRITICAL' });
    const active = item({ status: 'TODO' });

    const ranked = rankWorkItemsForDeveloper([done, cancelled, active], NOW);

    expect(ranked).toHaveLength(1);
    expect(ranked[0]?.workItemId).toBe(active.id);
  });

  it('keeps a blocked item visible but ranks it below actionable work, with a reason to escalate', () => {
    const blocked = item({ status: 'BLOCKED', priority: 'CRITICAL' });
    const actionable = item({ status: 'TODO', priority: 'LOW' });

    const ranked = rankWorkItemsForDeveloper([blocked, actionable], NOW);

    expect(rankOf(ranked, actionable.id)).toBe(1);
    expect(rankOf(ranked, blocked.id)).toBe(2);

    const blockedEntry = ranked.find((r) => r.workItemId === blocked.id);
    expect(blockedEntry?.reasons).toContain('Blocked — needs unblocking before work can continue');
  });

  it('assigns rank 1..N with no gaps or duplicates', () => {
    const items = [item(), item(), item({ status: 'BLOCKED' })];

    const ranked = rankWorkItemsForDeveloper(items, NOW);

    expect(ranked.map((r) => r.rank)).toEqual([1, 2, 3]);
  });

  it('falls back to a plain reason when nothing else distinguishes an item', () => {
    const plain = item({ status: 'TODO', priority: 'LOW' });

    const [only] = rankWorkItemsForDeveloper([plain], NOW);

    expect(only?.reasons).toEqual(['Next in queue']);
  });
});
