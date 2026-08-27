import { describe, expect, it } from 'vitest';

import {
  assessCommitmentRisk,
  computeDeliverySignals,
  DEFAULT_DELIVERY_SIGNAL_THRESHOLDS,
} from '../delivery-signals';
import { createCommitment } from '../meeting';
import { createPullRequestSnapshot, type PullRequestSnapshot } from '../github';
import { addExternalLink, createWorkItem, type WorkItem, type WorkItemStatus } from '../work-item';

const NOW = new Date('2026-06-15T12:00:00.000Z');

function hoursAgo(hours: number): Date {
  return new Date(NOW.getTime() - hours * 60 * 60 * 1000);
}

function hoursFromNow(hours: number): Date {
  return new Date(NOW.getTime() + hours * 60 * 60 * 1000);
}

let counter = 0;

function item(overrides: Partial<WorkItem> & { status?: WorkItemStatus } = {}): WorkItem {
  counter += 1;

  const base = createWorkItem({
    id: `work_${counter}`,
    organizationId: 'org_a',
    projectId: 'proj_1',
    type: 'TASK',
    title: 'Some work',
    dueAt: overrides.dueAt,
    assigneeId: overrides.assigneeId,
    now: overrides.createdAt ?? hoursAgo(72),
  });

  return { ...base, ...overrides, updatedAt: overrides.updatedAt ?? base.updatedAt };
}

function pr(overrides: Partial<PullRequestSnapshot> = {}): PullRequestSnapshot {
  return createPullRequestSnapshot({
    id: 'pr_1',
    organizationId: 'org_a',
    repositoryId: 'ghrepo_1',
    number: 42,
    title: 'Add refund endpoint',
    url: 'https://github.com/acme/repo/pull/42',
    state: overrides.state ?? 'OPEN',
    headBranch: 'feature/refund',
    authorLogin: 'dev1',
    now: overrides.lastSyncedAt ?? NOW,
  });
}

function withPrLink(workItem: WorkItem, prSnapshot: PullRequestSnapshot): WorkItem {
  return addExternalLink(
    workItem,
    { type: 'GITHUB_PULL_REQUEST', externalId: prSnapshot.id, url: null },
    NOW,
  );
}

function prMap(...prs: PullRequestSnapshot[]): ReadonlyMap<string, PullRequestSnapshot> {
  return new Map(prs.map((p) => [p.id, p]));
}

describe('computeDeliverySignals', () => {
  it('flags AT_RISK: IN_PROGRESS + due soon + no GitHub activity', () => {
    const workItem = item({ status: 'IN_PROGRESS', dueAt: hoursFromNow(10) });

    const signals = computeDeliverySignals(workItem, prMap(), NOW);

    expect(signals).toEqual([
      expect.objectContaining({ workItemId: workItem.id, signal: 'AT_RISK' }),
    ]);
  });

  it('does not flag AT_RISK when GitHub activity already exists', () => {
    const linkedPr = pr({ state: 'OPEN', lastSyncedAt: NOW });
    const workItem = withPrLink(item({ status: 'IN_PROGRESS', dueAt: hoursFromNow(10) }), linkedPr);

    const signals = computeDeliverySignals(workItem, prMap(linkedPr), NOW);

    expect(signals.some((s) => s.signal === 'AT_RISK')).toBe(false);
  });

  it('does not flag AT_RISK when the due date is comfortably in the future', () => {
    const workItem = item({ status: 'IN_PROGRESS', dueAt: hoursFromNow(200) });

    expect(computeDeliverySignals(workItem, prMap(), NOW)).toEqual([]);
  });

  it('flags REVIEW_WAITING: PR open past the wait threshold', () => {
    const stalePr = pr({
      state: 'OPEN',
      lastSyncedAt: hoursAgo(DEFAULT_DELIVERY_SIGNAL_THRESHOLDS.reviewWaitingHours + 5),
    });
    const workItem = withPrLink(item({ status: 'IN_REVIEW' }), stalePr);

    const signals = computeDeliverySignals(workItem, prMap(stalePr), NOW);

    expect(signals).toEqual([
      expect.objectContaining({ workItemId: workItem.id, signal: 'REVIEW_WAITING' }),
    ]);
  });

  it('does not flag REVIEW_WAITING for a freshly opened PR', () => {
    const freshPr = pr({ state: 'OPEN', lastSyncedAt: hoursAgo(1) });
    const workItem = withPrLink(item({ status: 'IN_REVIEW' }), freshPr);

    expect(computeDeliverySignals(workItem, prMap(freshPr), NOW)).toEqual([]);
  });

  it('flags SUGGEST_READY_FOR_QA: PR merged + WorkItem still IN_PROGRESS', () => {
    const mergedPr = pr({ state: 'MERGED' });
    const workItem = withPrLink(item({ status: 'IN_PROGRESS' }), mergedPr);

    const signals = computeDeliverySignals(workItem, prMap(mergedPr), NOW);

    expect(signals).toEqual([
      expect.objectContaining({ workItemId: workItem.id, signal: 'SUGGEST_READY_FOR_QA' }),
    ]);
  });

  it('does not flag SUGGEST_READY_FOR_QA once already moved past IN_PROGRESS', () => {
    const mergedPr = pr({ state: 'MERGED' });
    const workItem = withPrLink(item({ status: 'READY_FOR_QA', assigneeId: 'user_qa' }), mergedPr);

    expect(computeDeliverySignals(workItem, prMap(mergedPr), NOW)).toEqual([]);
  });

  it('flags QA_ASSIGNMENT_NEEDED: READY_FOR_QA with no assignee', () => {
    const workItem = item({ status: 'READY_FOR_QA', assigneeId: null });

    const signals = computeDeliverySignals(workItem, prMap(), NOW);

    expect(signals).toEqual([
      expect.objectContaining({ workItemId: workItem.id, signal: 'QA_ASSIGNMENT_NEEDED' }),
    ]);
  });

  it('does not flag QA_ASSIGNMENT_NEEDED once someone owns it', () => {
    const workItem = item({ status: 'READY_FOR_QA', assigneeId: 'user_qa' });

    expect(computeDeliverySignals(workItem, prMap(), NOW)).toEqual([]);
  });

  it('flags ESCALATION_NEEDED: BLOCKED past the age threshold', () => {
    const workItem = item({
      status: 'BLOCKED',
      updatedAt: hoursAgo(DEFAULT_DELIVERY_SIGNAL_THRESHOLDS.blockerEscalationHours + 1),
    });

    const signals = computeDeliverySignals(workItem, prMap(), NOW);

    expect(signals).toEqual([
      expect.objectContaining({ workItemId: workItem.id, signal: 'ESCALATION_NEEDED' }),
    ]);
  });

  it('does not flag ESCALATION_NEEDED for a freshly blocked item', () => {
    const workItem = item({ status: 'BLOCKED', updatedAt: hoursAgo(1) });

    expect(computeDeliverySignals(workItem, prMap(), NOW)).toEqual([]);
  });

  it('returns no signals for an on-track item with no GitHub or due-date pressure', () => {
    const workItem = item({ status: 'TODO' });

    expect(computeDeliverySignals(workItem, prMap(), NOW)).toEqual([]);
  });
});

describe('assessCommitmentRisk', () => {
  function commitment(overrides: { dueAt?: Date | null } = {}) {
    return createCommitment({
      id: 'commit_1',
      organizationId: 'org_a',
      text: 'Manish will finish the refund API today.',
      source: { meetingId: 'meeting_1', timestampStartSeconds: 10, timestampEndSeconds: 15 },
      dueAt: overrides.dueAt,
      now: hoursAgo(72),
    });
  }

  it('leaves a fulfilled commitment alone regardless of due date', () => {
    const fulfilled = { ...commitment({ dueAt: hoursAgo(100) }), status: 'FULFILLED' as const };

    const result = assessCommitmentRisk(fulfilled, [], NOW);

    expect(result.status).toBe('FULFILLED');
    expect(result.reason).toBeNull();
  });

  it('marks OVERDUE when the due date has passed with no linked progress', () => {
    const overdue = commitment({ dueAt: hoursAgo(5) });

    const result = assessCommitmentRisk(overdue, [], NOW);

    expect(result.status).toBe('OVERDUE');
  });

  it('marks AT_RISK when due soon with no linked progress', () => {
    const dueSoon = commitment({ dueAt: hoursFromNow(5) });

    const result = assessCommitmentRisk(dueSoon, [], NOW);

    expect(result.status).toBe('AT_RISK');
  });

  it('does not flag AT_RISK when a linked work item shows real progress', () => {
    const dueSoon = commitment({ dueAt: hoursFromNow(5) });
    const inProgress = item({ status: 'IN_PROGRESS' });

    const result = assessCommitmentRisk(dueSoon, [inProgress], NOW);

    expect(result.status).toBe('OPEN');
  });

  it('leaves a commitment with no due date alone', () => {
    const noDueDate = commitment({ dueAt: null });

    const result = assessCommitmentRisk(noDueDate, [], NOW);

    expect(result.status).toBe('OPEN');
    expect(result.reason).toBeNull();
  });

  it('leaves a commitment comfortably before its due date alone', () => {
    const notDueYet = commitment({ dueAt: hoursFromNow(200) });

    const result = assessCommitmentRisk(notDueYet, [], NOW);

    expect(result.status).toBe('OPEN');
  });
});
