import type { Commitment } from './meeting';
import type { PullRequestSnapshot } from './github';
import { isTerminal, type WorkItem } from './work-item';

/**
 * Delivery Signals (§30, Milestone 10) — the deterministic rules wired for
 * real, now that Milestone 7 actually populates `PullRequestSnapshot` and
 * `WorkItem.externalLinks`, and Milestone 9 populates `Commitment`.
 *
 * Each rule only uses data this codebase actually captures. §30's
 * "PR open + checks passed + review pending" rule is simplified to "PR
 * open past a threshold" — there is no check-run/review webhook ingestion
 * (Milestone 7 only handles `pull_request` and `push` events), and
 * fabricating a "checks passed" fact this code never observed would
 * violate §40's "never claim certainty beyond available data." That gap is
 * named, not hidden.
 */

export const DELIVERY_SIGNALS = [
  'AT_RISK',
  'REVIEW_WAITING',
  'SUGGEST_READY_FOR_QA',
  'QA_ASSIGNMENT_NEEDED',
  'ESCALATION_NEEDED',
] as const;
export type DeliverySignal = (typeof DELIVERY_SIGNALS)[number];

export interface DeliverySignalResult {
  readonly workItemId: string;
  readonly signal: DeliverySignal;
  readonly reason: string;
}

export interface DeliverySignalThresholds {
  readonly dueSoonHours: number;
  readonly reviewWaitingHours: number;
  readonly blockerEscalationHours: number;
}

export const DEFAULT_DELIVERY_SIGNAL_THRESHOLDS: DeliverySignalThresholds = {
  dueSoonHours: 48,
  reviewWaitingHours: 24,
  blockerEscalationHours: 24,
};

function hoursBetween(from: Date, to: Date): number {
  return (to.getTime() - from.getTime()) / (1000 * 60 * 60);
}

function hasGitHubActivity(workItem: WorkItem): boolean {
  return workItem.externalLinks.some((link) => link.type === 'GITHUB_PULL_REQUEST');
}

function pullRequestFor(
  workItem: WorkItem,
  pullRequestsByExternalId: ReadonlyMap<string, PullRequestSnapshot>,
): PullRequestSnapshot | null {
  const link = workItem.externalLinks.find((candidate) => candidate.type === 'GITHUB_PULL_REQUEST');
  if (link === undefined) return null;

  return pullRequestsByExternalId.get(link.externalId) ?? null;
}

/**
 * Computes every delivery signal that applies to one work item. Usually 0-1
 * signals — the rules are gated by mostly-disjoint statuses — but returns an
 * array rather than assuming exclusivity.
 */
export function computeDeliverySignals(
  workItem: WorkItem,
  pullRequestsByExternalId: ReadonlyMap<string, PullRequestSnapshot>,
  now: Date,
  thresholds: DeliverySignalThresholds = DEFAULT_DELIVERY_SIGNAL_THRESHOLDS,
): readonly DeliverySignalResult[] {
  const results: DeliverySignalResult[] = [];
  const pr = pullRequestFor(workItem, pullRequestsByExternalId);

  // IN_PROGRESS + due soon + no GitHub activity → AT_RISK.
  if (
    workItem.status === 'IN_PROGRESS' &&
    workItem.dueAt !== null &&
    !hasGitHubActivity(workItem)
  ) {
    const hoursUntilDue = hoursBetween(now, workItem.dueAt);

    if (hoursUntilDue <= thresholds.dueSoonHours) {
      results.push({
        workItemId: workItem.id,
        signal: 'AT_RISK',
        reason:
          hoursUntilDue < 0
            ? 'Due date has passed with no linked GitHub activity.'
            : 'Due soon with no linked GitHub activity.',
      });
    }
  }

  if (pr !== null) {
    // PR open past the wait threshold → REVIEW_WAITING.
    if (
      pr.state === 'OPEN' &&
      hoursBetween(pr.lastSyncedAt, now) >= thresholds.reviewWaitingHours
    ) {
      results.push({
        workItemId: workItem.id,
        signal: 'REVIEW_WAITING',
        reason: `Linked PR has been open for ${Math.round(hoursBetween(pr.lastSyncedAt, now))}h with no update.`,
      });
    }

    // PR merged + WorkItem still IN_PROGRESS → SUGGEST_READY_FOR_QA.
    if (pr.state === 'MERGED' && workItem.status === 'IN_PROGRESS') {
      results.push({
        workItemId: workItem.id,
        signal: 'SUGGEST_READY_FOR_QA',
        reason: 'Linked PR has merged, but the work item has not moved to Ready for QA.',
      });
    }
  }

  // READY_FOR_QA + no owner → QA_ASSIGNMENT_NEEDED.
  if (workItem.status === 'READY_FOR_QA' && workItem.assigneeId === null) {
    results.push({
      workItemId: workItem.id,
      signal: 'QA_ASSIGNMENT_NEEDED',
      reason: 'Ready for QA with no assignee.',
    });
  }

  // BLOCKED past the escalation threshold → ESCALATION_NEEDED.
  if (workItem.status === 'BLOCKED') {
    const blockedHours = hoursBetween(workItem.updatedAt, now);

    if (blockedHours >= thresholds.blockerEscalationHours) {
      results.push({
        workItemId: workItem.id,
        signal: 'ESCALATION_NEEDED',
        reason: `Blocked for ${Math.round(blockedHours)}h, past the ${thresholds.blockerEscalationHours}h threshold.`,
      });
    }
  }

  return results;
}

export interface CommitmentRiskResult {
  readonly commitmentId: string;
  readonly status: Commitment['status'];
  readonly reason: string | null;
}

/**
 * Commitment monitoring (§13, §40): compares a commitment's due date against
 * whether any linked `WorkItem` shows real progress. Never claims a
 * commitment is at risk or overdue beyond what the dates and linked-item
 * statuses actually show.
 */
export function assessCommitmentRisk(
  commitment: Commitment,
  linkedWorkItems: readonly WorkItem[],
  now: Date,
  atRiskWithinHours = 24,
): CommitmentRiskResult {
  if (commitment.status === 'FULFILLED' || commitment.status === 'CANCELLED') {
    return { commitmentId: commitment.id, status: commitment.status, reason: null };
  }

  if (commitment.dueAt === null) {
    return { commitmentId: commitment.id, status: commitment.status, reason: null };
  }

  const hasProgress = linkedWorkItems.some(
    (item) => item.status === 'IN_PROGRESS' || isTerminal(item.status),
  );
  const hoursUntilDue = hoursBetween(now, commitment.dueAt);

  if (hoursUntilDue < 0) {
    return {
      commitmentId: commitment.id,
      status: 'OVERDUE',
      reason: hasProgress
        ? 'Past due, though a linked work item shows progress.'
        : 'Past due with no linked work item showing progress.',
    };
  }

  if (hoursUntilDue <= atRiskWithinHours && !hasProgress) {
    return {
      commitmentId: commitment.id,
      status: 'AT_RISK',
      reason: 'Due soon with no linked work item showing progress.',
    };
  }

  return { commitmentId: commitment.id, status: commitment.status, reason: null };
}
