import { describe, expect, it } from 'vitest';

import { AppError } from '@pulseos/shared';

import {
  allowedTransitionsFrom,
  assignWorkItem,
  canTransition,
  changeWorkItemPriority,
  createWorkItem,
  isTerminal,
  transitionWorkItem,
  updateWorkItemDetails,
  WORK_ITEM_STATUSES,
  type WorkItemStatus,
} from '../work-item';

const NOW = new Date('2026-01-01T00:00:00.000Z');
const LATER = new Date('2026-02-01T00:00:00.000Z');

function item(status: WorkItemStatus = 'BACKLOG') {
  return {
    ...createWorkItem({
      id: 'work_1',
      organizationId: 'org_a',
      projectId: 'proj_1',
      type: 'TASK',
      title: 'Ship the thing',
      now: NOW,
    }),
    status,
  };
}

describe('createWorkItem', () => {
  it('defaults to a backlog item at medium priority with no external links', () => {
    const created = item();

    expect(created.status).toBe('BACKLOG');
    expect(created.priority).toBe('MEDIUM');
    expect(created.source).toBe('MANUAL');
    expect(created.externalLinks).toEqual([]);
    expect(created.assigneeId).toBeNull();
  });

  it('rejects a title that is too short', () => {
    expect(() =>
      createWorkItem({
        id: 'work_1',
        organizationId: 'org_a',
        projectId: 'proj_1',
        type: 'TASK',
        title: 'x',
        now: NOW,
      }),
    ).toThrowError(AppError);
  });
});

describe('status transitions', () => {
  it('walks the normal path from backlog to done', () => {
    const path: WorkItemStatus[] = [
      'TODO',
      'IN_PROGRESS',
      'IN_REVIEW',
      'READY_FOR_QA',
      'TESTING',
      'DONE',
    ];

    let current = item();

    for (const next of path) {
      current = transitionWorkItem(current, next, LATER);
      expect(current.status).toBe(next);
    }
  });

  it('refuses to skip from backlog straight to done', () => {
    expect(() => transitionWorkItem(item('BACKLOG'), 'DONE', LATER)).toThrowError(
      /Cannot move work item/,
    );
  });

  it('refuses to move a cancelled item anywhere except back to the backlog', () => {
    for (const status of WORK_ITEM_STATUSES) {
      if (status === 'CANCELLED' || status === 'BACKLOG') continue;

      expect(() => transitionWorkItem(item('CANCELLED'), status, LATER)).toThrowError(AppError);
    }

    expect(transitionWorkItem(item('CANCELLED'), 'BACKLOG', LATER).status).toBe('BACKLOG');
  });

  it('allows reopening a done item but nothing else from done', () => {
    expect(transitionWorkItem(item('DONE'), 'IN_PROGRESS', LATER).status).toBe('IN_PROGRESS');

    for (const status of WORK_ITEM_STATUSES) {
      if (status === 'DONE' || status === 'IN_PROGRESS') continue;

      expect(() => transitionWorkItem(item('DONE'), status, LATER)).toThrowError(AppError);
    }
  });

  it('sends a failed test back to development, never straight to done', () => {
    expect(canTransition('TESTING', 'FAILED')).toBe(true);
    expect(canTransition('FAILED', 'IN_PROGRESS')).toBe(true);
    expect(canTransition('FAILED', 'DONE')).toBe(false);
  });

  it('reports a no-op transition as a no-op rather than an error', () => {
    const inProgress = item('IN_PROGRESS');

    expect(transitionWorkItem(inProgress, 'IN_PROGRESS', LATER)).toBe(inProgress);
  });

  it('names the legal destinations when it refuses', () => {
    const error = (() => {
      try {
        transitionWorkItem(item('BACKLOG'), 'TESTING', LATER);
        return null;
      } catch (caught) {
        return caught as AppError;
      }
    })();

    expect(error?.category).toBe('CONFLICT');
    expect(error?.details?.['allowed']).toEqual(['TODO', 'CANCELLED']);
  });

  it('describes the refusal in words a user can act on', () => {
    const error = (() => {
      try {
        transitionWorkItem(item('READY_FOR_QA'), 'DONE', LATER);
        return null;
      } catch (caught) {
        return caught as AppError;
      }
    })();

    expect(error?.toPublicJSON().error.message).toBe(
      'A ready for QA item cannot be moved to done.',
    );
  });

  it('every status has at least one way out except by design', () => {
    for (const status of WORK_ITEM_STATUSES) {
      expect(allowedTransitionsFrom(status).length).toBeGreaterThan(0);
    }
  });

  it('no transition table entry points at itself', () => {
    for (const status of WORK_ITEM_STATUSES) {
      expect(allowedTransitionsFrom(status)).not.toContain(status);
    }
  });

  it('marks done and cancelled as terminal', () => {
    expect(isTerminal('DONE')).toBe(true);
    expect(isTerminal('CANCELLED')).toBe(true);
    expect(isTerminal('IN_PROGRESS')).toBe(false);
  });
});

describe('field updates', () => {
  it('assigns and unassigns', () => {
    const assigned = assignWorkItem(item(), 'user_2', LATER);

    expect(assigned.assigneeId).toBe('user_2');
    expect(assigned.updatedAt).toBe(LATER);
    expect(assignWorkItem(assigned, null, LATER).assigneeId).toBeNull();
  });

  it('changes priority', () => {
    expect(changeWorkItemPriority(item(), 'CRITICAL', LATER).priority).toBe('CRITICAL');
  });

  it('rejects an empty update rather than silently touching updatedAt', () => {
    expect(() => updateWorkItemDetails(item(), {}, LATER)).toThrowError(/No fields/);
  });

  it('updates only the fields supplied', () => {
    const updated = updateWorkItemDetails(item(), { title: 'A better title' }, LATER);

    expect(updated.title).toBe('A better title');
    expect(updated.description).toBeNull();
    expect(updated.status).toBe('BACKLOG');
  });
});
