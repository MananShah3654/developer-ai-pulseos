import type { Priority } from './work-item';
import { isTerminal, type WorkItem } from './work-item';

/**
 * Developer Priority Engine (§41, Milestone 4).
 *
 * Produces an explainable ranking, never an opaque score: `reasons` is what
 * the UI shows, and `rank` only exists to order the list. The internal score
 * that decides `rank` is never exposed.
 *
 * Scored factors are limited to what Milestone 2's data model actually
 * carries — priority, due date, and current status. §41 also names
 * dependency impact, customer/production/release impact, QA-blocking, and
 * manager priority; those need Jira/GitHub/dependency links that do not
 * exist until later milestones and are deliberately not simulated here.
 */

const PRIORITY_WEIGHT: Record<Priority, number> = {
  CRITICAL: 3000,
  HIGH: 2000,
  MEDIUM: 1000,
  LOW: 0,
};

function hoursBetween(from: Date, to: Date): number {
  return (to.getTime() - from.getTime()) / (1000 * 60 * 60);
}

export interface WorkRecommendation {
  readonly workItemId: string;
  readonly rank: number;
  readonly reasons: readonly string[];
}

/**
 * Ranks a developer's own actionable work items.
 *
 * Terminal items (`DONE`, `CANCELLED`) are dropped — there is nothing left
 * to focus on. `BLOCKED` items are kept but pushed toward the bottom with a
 * reason to escalate rather than hidden, so a developer still sees what is
 * stuck instead of losing it off the board.
 */
export function rankWorkItemsForDeveloper(
  items: readonly WorkItem[],
  now: Date,
): readonly WorkRecommendation[] {
  const scored = items
    .filter((item) => !isTerminal(item.status))
    .map((item) => {
      const reasons: string[] = [];
      let score = PRIORITY_WEIGHT[item.priority];

      if (item.priority === 'CRITICAL') reasons.push('Critical priority');
      else if (item.priority === 'HIGH') reasons.push('High priority');

      if (item.dueAt !== null) {
        const hoursUntilDue = hoursBetween(now, item.dueAt);

        if (hoursUntilDue < 0) {
          score += 6000;
          reasons.push('Overdue');
        } else if (hoursUntilDue <= 24) {
          score += 2500;
          reasons.push('Due today');
        } else if (hoursUntilDue <= 24 * 7) {
          score += 500;
          reasons.push(`Due in ${Math.max(1, Math.round(hoursUntilDue / 24))}d`);
        }
      }

      if (item.status === 'BLOCKED') {
        score -= 5000;
        reasons.push('Blocked — needs unblocking before work can continue');
      } else if (item.status === 'IN_PROGRESS') {
        score += 300;
        reasons.push('Already in progress');
      } else if (item.status === 'IN_REVIEW' || item.status === 'READY_FOR_QA') {
        // Waiting on someone else — still worth showing, not worth starting.
        score -= 200;
      }

      return { item, score, reasons };
    });

  scored.sort(
    (a, b) => b.score - a.score || a.item.createdAt.getTime() - b.item.createdAt.getTime(),
  );

  return scored.map((entry, index) => ({
    workItemId: entry.item.id,
    rank: index + 1,
    reasons: entry.reasons.length > 0 ? entry.reasons : ['Next in queue'],
  }));
}
