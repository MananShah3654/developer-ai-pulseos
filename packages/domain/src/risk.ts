import { isTerminal, type WorkItem, type WorkItemStatus } from './work-item';

/**
 * Deterministic risk signals (§40, Milestone 3).
 *
 * Explicitly not AI: every level and reason here is computed from fields
 * that already exist on a `WorkItem` — due date, status, and how long an
 * item has sat in `BLOCKED` (approximated by `updatedAt`, since Milestone 2
 * does not yet record a separate "blocked since" timestamp). Dependency
 * status, PR/review/QA wait, commitment due dates, and release dates are
 * named in §40 but require Jira/GitHub/commitment data that does not exist
 * until Milestones 6-10 — they are deliberately absent here rather than
 * faked. AI is layered on top of this, later, to explain — never to invent
 * — the risk state (§10 Risk + Focus Intelligence milestone).
 */

export const RISK_LEVELS = ['ON_TRACK', 'AT_RISK', 'ESCALATE'] as const;
export type RiskLevel = (typeof RISK_LEVELS)[number];

export interface WorkItemRisk {
  readonly workItemId: string;
  readonly level: RiskLevel;
  readonly reasons: readonly string[];
}

export interface RiskThresholds {
  /** Hours a BLOCKED item may sit before its risk escalates. */
  readonly blockerEscalationHours: number;
  /** Hours before a due date at which an item is flagged AT_RISK. */
  readonly dueSoonHours: number;
}

export const DEFAULT_RISK_THRESHOLDS: RiskThresholds = {
  blockerEscalationHours: 24,
  dueSoonHours: 48,
};

const RISK_RANK: Record<RiskLevel, number> = { ON_TRACK: 0, AT_RISK: 1, ESCALATE: 2 };

function worseLevel(a: RiskLevel, b: RiskLevel): RiskLevel {
  return RISK_RANK[b] > RISK_RANK[a] ? b : a;
}

function hoursBetween(from: Date, to: Date): number {
  return (to.getTime() - from.getTime()) / (1000 * 60 * 60);
}

function formatDuration(hours: number): string {
  const rounded = Math.max(0, Math.round(hours));
  return rounded < 24 ? `${rounded}h` : `${Math.round(rounded / 24)}d`;
}

/**
 * Assesses a single work item against the deterministic signals available in
 * Milestone 2's data model. Terminal items (`DONE`, `CANCELLED`) are always
 * `ON_TRACK` — there is nothing left to be at risk of.
 */
export function assessWorkItemRisk(
  workItem: WorkItem,
  now: Date,
  thresholds: RiskThresholds = DEFAULT_RISK_THRESHOLDS,
): WorkItemRisk {
  if (isTerminal(workItem.status)) {
    return { workItemId: workItem.id, level: 'ON_TRACK', reasons: [] };
  }

  const reasons: string[] = [];
  let level: RiskLevel = 'ON_TRACK';

  if (workItem.status === 'BLOCKED') {
    const blockedHours = hoursBetween(workItem.updatedAt, now);
    reasons.push(`Blocked for ${formatDuration(blockedHours)}`);
    level = worseLevel(
      level,
      blockedHours >= thresholds.blockerEscalationHours ? 'ESCALATE' : 'AT_RISK',
    );
  }

  if (workItem.dueAt !== null) {
    const hoursUntilDue = hoursBetween(now, workItem.dueAt);

    if (hoursUntilDue < 0) {
      reasons.push(`Past due by ${formatDuration(-hoursUntilDue)}`);
      level = worseLevel(level, 'ESCALATE');
    } else if (hoursUntilDue <= thresholds.dueSoonHours) {
      reasons.push(`Due within ${formatDuration(hoursUntilDue)}`);
      level = worseLevel(level, 'AT_RISK');
    }
  }

  if (
    workItem.priority === 'CRITICAL' &&
    (workItem.status === 'BACKLOG' || workItem.status === 'TODO')
  ) {
    reasons.push('Critical priority with no work started');
    level = worseLevel(level, 'AT_RISK');
  }

  return { workItemId: workItem.id, level, reasons };
}

export interface ProjectRiskSummary {
  readonly projectId: string;
  readonly level: RiskLevel;
  readonly atRiskCount: number;
  readonly escalateCount: number;
  /** Reasons drawn from the highest-risk items, capped for display. */
  readonly topReasons: readonly string[];
}

/** Rolls per-item risk up to a single project-level signal (§33 Project Risk). */
export function summarizeProjectRisk(
  projectId: string,
  items: readonly WorkItem[],
  now: Date,
  thresholds: RiskThresholds = DEFAULT_RISK_THRESHOLDS,
): ProjectRiskSummary {
  const assessments = items
    .filter((item) => item.projectId === projectId)
    .map((item) => assessWorkItemRisk(item, now, thresholds));

  const atRiskCount = assessments.filter((a) => a.level === 'AT_RISK').length;
  const escalateCount = assessments.filter((a) => a.level === 'ESCALATE').length;

  const level = assessments.reduce<RiskLevel>((worst, a) => worseLevel(worst, a.level), 'ON_TRACK');

  const topReasons = assessments
    .filter((a) => a.level !== 'ON_TRACK')
    .sort((a, b) => RISK_RANK[b.level] - RISK_RANK[a.level])
    .flatMap((a) => a.reasons)
    .slice(0, 4);

  return { projectId, level, atRiskCount, escalateCount, topReasons };
}

/**
 * The Attention Inbox (§39): three deduplicated sections, one entry per work
 * item — an item that would qualify for more than one section is placed in
 * the most urgent one only.
 */
export const ATTENTION_CATEGORIES = ['NEEDS_ACTION', 'WAITING', 'FYI'] as const;
export type AttentionCategory = (typeof ATTENTION_CATEGORIES)[number];

export interface AttentionItem {
  readonly workItemId: string;
  readonly category: AttentionCategory;
  readonly headline: string;
  readonly detail: string;
}

const CATEGORY_RANK: Record<AttentionCategory, number> = { NEEDS_ACTION: 0, WAITING: 1, FYI: 2 };

const WAITING_STATUSES: readonly WorkItemStatus[] = ['IN_REVIEW', 'READY_FOR_QA'];

export function buildAttentionInbox(
  items: readonly WorkItem[],
  now: Date,
  options: { thresholds?: RiskThresholds; recentCompletionHours?: number } = {},
): readonly AttentionItem[] {
  const thresholds = options.thresholds ?? DEFAULT_RISK_THRESHOLDS;
  const recentCompletionHours = options.recentCompletionHours ?? 24;
  const entries: AttentionItem[] = [];

  for (const item of items) {
    const risk = assessWorkItemRisk(item, now, thresholds);

    if (risk.level === 'ESCALATE') {
      entries.push({
        workItemId: item.id,
        category: 'NEEDS_ACTION',
        headline: item.title,
        detail: risk.reasons.join(' · '),
      });
      continue;
    }

    if (WAITING_STATUSES.includes(item.status)) {
      entries.push({
        workItemId: item.id,
        category: 'WAITING',
        headline: item.title,
        detail: item.status === 'IN_REVIEW' ? 'Waiting on review' : 'Waiting on QA',
      });
      continue;
    }

    if (item.status === 'DONE' && hoursBetween(item.updatedAt, now) <= recentCompletionHours) {
      entries.push({
        workItemId: item.id,
        category: 'FYI',
        headline: item.title,
        detail: 'Completed',
      });
    }
  }

  return entries.sort((a, b) => CATEGORY_RANK[a.category] - CATEGORY_RANK[b.category]);
}

/**
 * Team Workload (§42): only signals that reflect actual assigned work — no
 * keyboard/mouse/screen/webcam tracking, no online-presence scoring.
 */
export interface TeamWorkloadEntry {
  readonly userId: string;
  readonly activeItems: number;
  readonly blockedItems: number;
  readonly overdueItems: number;
  readonly overloaded: boolean;
}

export const DEFAULT_OVERLOAD_THRESHOLD = 6;

export function computeTeamWorkload(
  items: readonly WorkItem[],
  now: Date,
  overloadThreshold: number = DEFAULT_OVERLOAD_THRESHOLD,
): readonly TeamWorkloadEntry[] {
  const byUser = new Map<string, { active: number; blocked: number; overdue: number }>();

  for (const item of items) {
    if (item.assigneeId === null || isTerminal(item.status)) continue;

    const entry = byUser.get(item.assigneeId) ?? { active: 0, blocked: 0, overdue: 0 };
    entry.active += 1;
    if (item.status === 'BLOCKED') entry.blocked += 1;
    if (item.dueAt !== null && item.dueAt.getTime() < now.getTime()) entry.overdue += 1;
    byUser.set(item.assigneeId, entry);
  }

  return [...byUser.entries()]
    .map(([userId, entry]) => ({
      userId,
      activeItems: entry.active,
      blockedItems: entry.blocked,
      overdueItems: entry.overdue,
      overloaded: entry.active > overloadThreshold,
    }))
    .sort((a, b) => b.activeItems - a.activeItems);
}
