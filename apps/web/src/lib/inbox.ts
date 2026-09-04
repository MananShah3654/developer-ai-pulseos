/**
 * The Universal Work Inbox's merge logic (§80, Milestone 19) — pure and
 * server-agnostic so it's directly testable without a browser.
 *
 * "Deduplicates Jira tasks, GitHub reviews, QA failures, meeting
 * commitments, messages/emails, agent escalations, and approvals into
 * outcome-oriented items" is the milestone's own framing — and this
 * system already funnels every one of those sources into a `WorkItem`
 * (Jira/GitHub via §29/§50 correlation, QA via §35, meetings via §33,
 * knowledge/comms mentions via §79's `MENTIONS` edge). Re-fetching and
 * re-deduplicating each source a second time here would duplicate work
 * the rest of the architecture already does; the Inbox instead unifies
 * the three kinds of "needs a human" state that don't already collapse
 * into a WorkItem list on their own: WorkItems actually needing action,
 * pending Approvals, and open Escalations.
 */

export type InboxItemKind = 'WORK_ITEM' | 'APPROVAL' | 'ESCALATION';

export interface InboxItem {
  readonly kind: InboxItemKind;
  readonly id: string;
  readonly title: string;
  readonly detail: string;
  readonly url: string;
  readonly occurredAt: string; // ISO — kept as a string so this stays JSON-safe end to end
  readonly priorityRank: number; // lower sorts first
}

export interface InboxWorkItemInput {
  readonly id: string;
  readonly title: string;
  readonly status: 'BLOCKED' | 'FAILED' | 'READY_FOR_QA' | 'TESTING';
  readonly priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  readonly updatedAt: string;
}

export interface InboxApprovalInput {
  readonly id: string;
  readonly actionType: string;
  readonly requestedAt: string;
}

export interface InboxEscalationInput {
  readonly id: string;
  readonly reason: string;
  readonly createdAt: string;
  readonly goalId: string;
}

const PRIORITY_RANK: Record<InboxWorkItemInput['priority'], number> = {
  CRITICAL: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
};

const STATUS_DETAIL: Record<InboxWorkItemInput['status'], string> = {
  BLOCKED: 'Blocked — needs a decision to move forward',
  FAILED: 'Failed QA — needs rework',
  READY_FOR_QA: 'Ready for QA',
  TESTING: 'Currently in testing',
};

export function buildUniversalInbox(
  slug: string,
  input: {
    workItems: readonly InboxWorkItemInput[];
    approvals: readonly InboxApprovalInput[];
    escalations: readonly InboxEscalationInput[];
  },
): readonly InboxItem[] {
  const items: InboxItem[] = [];

  for (const item of input.workItems) {
    items.push({
      kind: 'WORK_ITEM',
      id: item.id,
      title: item.title,
      detail: STATUS_DETAIL[item.status],
      url: `/org/${slug}/work`,
      occurredAt: item.updatedAt,
      priorityRank: PRIORITY_RANK[item.priority],
    });
  }

  for (const approval of input.approvals) {
    items.push({
      kind: 'APPROVAL',
      id: approval.id,
      title: `Approval needed: ${approval.actionType}`,
      detail: 'An AI-proposed action is waiting on your review.',
      url: `/org/${slug}/approvals`,
      occurredAt: approval.requestedAt,
      priorityRank: 0, // an approval blocks real work from proceeding — always urgent
    });
  }

  for (const escalation of input.escalations) {
    items.push({
      kind: 'ESCALATION',
      id: escalation.id,
      title: 'AI employee escalation',
      detail: escalation.reason,
      url: `/org/${slug}/goals`,
      occurredAt: escalation.createdAt,
      priorityRank: 0, // an AI employee asking for help is always urgent
    });
  }

  return items.sort((left, right) => {
    if (left.priorityRank !== right.priorityRank) return left.priorityRank - right.priorityRank;
    return new Date(right.occurredAt).getTime() - new Date(left.occurredAt).getTime();
  });
}
