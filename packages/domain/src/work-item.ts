import { conflictError, validationError } from '@pulseos/shared';

import { assertNonEmptyString } from './validation';

/**
 * The central execution entity (§11).
 *
 * Deliberately NOT shaped by Jira. A Jira issue is one possible external
 * projection of a WorkItem, linked through `externalLinks`; it is never the
 * source of truth.
 *
 * Two shape notes against §11's illustrative TypeScript, applied for
 * consistency with the entities from Milestone 1:
 *
 * - Timestamps are `Date`, not ISO strings. Serialization to ISO happens at
 *   the API boundary, and to Firestore `Timestamp` in the converters.
 * - Absent values are `null` rather than optional, so a field cannot be
 *   silently forgotten when constructing one.
 */

export const WORK_ITEM_TYPES = [
  'TASK',
  'BUG',
  'FEATURE',
  'REQUIREMENT',
  'EPIC',
  'FOLLOW_UP',
] as const;
export type WorkItemType = (typeof WORK_ITEM_TYPES)[number];

export const WORK_ITEM_STATUSES = [
  'BACKLOG',
  'TODO',
  'IN_PROGRESS',
  'BLOCKED',
  'IN_REVIEW',
  'READY_FOR_QA',
  'TESTING',
  'FAILED',
  'DONE',
  'CANCELLED',
] as const;
export type WorkItemStatus = (typeof WORK_ITEM_STATUSES)[number];

export const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;
export type Priority = (typeof PRIORITIES)[number];

export const WORK_SOURCES = [
  'MANUAL',
  'MEETING',
  'DOCUMENT',
  'CLIENT_FEEDBACK',
  'JIRA',
  'GITHUB',
  'AI',
  'QA',
] as const;
export type WorkSource = (typeof WORK_SOURCES)[number];

export const EXTERNAL_LINK_TYPES = [
  'JIRA_ISSUE',
  'GITHUB_PULL_REQUEST',
  'GITHUB_COMMIT',
  'MEETING',
  'DOCUMENT',
  'CLIENT_FEEDBACK',
  'REQUIREMENT',
  'WORK_ITEM',
  'GOAL',
] as const;
export type ExternalLinkType = (typeof EXTERNAL_LINK_TYPES)[number];

export interface ExternalLink {
  readonly type: ExternalLinkType;
  readonly externalId: string;
  readonly url: string | null;
}

export interface WorkItem {
  readonly id: string;
  readonly organizationId: string;
  readonly projectId: string;

  readonly type: WorkItemType;
  readonly title: string;
  readonly description: string | null;

  readonly status: WorkItemStatus;
  readonly priority: Priority;

  readonly assigneeId: string | null;
  readonly reporterId: string | null;

  readonly dueAt: Date | null;

  readonly source: WorkSource;
  readonly externalLinks: readonly ExternalLink[];

  /** Times a QA cycle has ended in `FAILED` (§35, Milestone 11) — distinguishes "testing for the first time" from "retest" without a separate status. */
  readonly failedTestCount: number;

  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export function isWorkItemStatus(value: unknown): value is WorkItemStatus {
  return typeof value === 'string' && (WORK_ITEM_STATUSES as readonly string[]).includes(value);
}

export function isWorkItemType(value: unknown): value is WorkItemType {
  return typeof value === 'string' && (WORK_ITEM_TYPES as readonly string[]).includes(value);
}

export function isPriority(value: unknown): value is Priority {
  return typeof value === 'string' && (PRIORITIES as readonly string[]).includes(value);
}

/**
 * Allowed status transitions.
 *
 * Enforced server-side (Milestone 2 requirement): the UI offering a
 * transition is not what makes it legal, and an API caller bypassing the UI
 * must be rejected the same way.
 *
 * Two edges are deliberate rather than obvious:
 *
 * - DONE -> IN_PROGRESS reopens work that turned out to be incomplete.
 * - CANCELLED -> BACKLOG restores work that was cancelled by mistake.
 *
 * Everything else out of a terminal state is refused, so "done" and
 * "cancelled" cannot quietly become anything at all.
 */
const ALLOWED_TRANSITIONS: Record<WorkItemStatus, readonly WorkItemStatus[]> = {
  BACKLOG: ['TODO', 'CANCELLED'],
  TODO: ['IN_PROGRESS', 'BACKLOG', 'CANCELLED'],
  IN_PROGRESS: ['BLOCKED', 'IN_REVIEW', 'READY_FOR_QA', 'TODO', 'CANCELLED'],
  BLOCKED: ['IN_PROGRESS', 'TODO', 'CANCELLED'],
  IN_REVIEW: ['IN_PROGRESS', 'READY_FOR_QA', 'CANCELLED'],
  READY_FOR_QA: ['TESTING', 'IN_PROGRESS', 'CANCELLED'],
  TESTING: ['DONE', 'FAILED', 'CANCELLED'],
  FAILED: ['IN_PROGRESS', 'CANCELLED'],
  DONE: ['IN_PROGRESS'],
  CANCELLED: ['BACKLOG'],
};

export function allowedTransitionsFrom(status: WorkItemStatus): readonly WorkItemStatus[] {
  return ALLOWED_TRANSITIONS[status];
}

export function canTransition(from: WorkItemStatus, to: WorkItemStatus): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export interface CreateWorkItemInput {
  id: string;
  organizationId: string;
  projectId: string;
  type: WorkItemType;
  title: string;
  description?: string | null;
  status?: WorkItemStatus;
  priority?: Priority;
  assigneeId?: string | null;
  reporterId?: string | null;
  dueAt?: Date | null;
  source?: WorkSource;
  now: Date;
}

export function createWorkItem({
  id,
  organizationId,
  projectId,
  type,
  title,
  description = null,
  status = 'BACKLOG',
  priority = 'MEDIUM',
  assigneeId = null,
  reporterId = null,
  dueAt = null,
  source = 'MANUAL',
  now,
}: CreateWorkItemInput): WorkItem {
  return {
    id,
    organizationId,
    projectId,
    type,
    title: assertNonEmptyString(title, 'Title', { min: 3, max: 200 }),
    description: description === null ? null : description.trim(),
    status,
    priority,
    assigneeId,
    reporterId,
    dueAt,
    source,
    // Populated by the Jira and GitHub milestones; empty until then.
    externalLinks: [],
    failedTestCount: 0,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Moves a work item to a new status, or refuses.
 *
 * Refusal carries the legal destinations, so a client can render accurate
 * options without duplicating this table.
 */
export function transitionWorkItem(
  workItem: WorkItem,
  status: WorkItemStatus,
  now: Date,
): WorkItem {
  if (workItem.status === status) return workItem;

  if (!canTransition(workItem.status, status)) {
    throw conflictError(
      `Cannot move work item ${workItem.id} from ${workItem.status} to ${status}`,
      {
        code: 'work_item.invalid_transition',
        userMessage: `A ${formatStatus(workItem.status)} item cannot be moved to ${formatStatus(status)}.`,
        details: {
          workItemId: workItem.id,
          from: workItem.status,
          to: status,
          allowed: allowedTransitionsFrom(workItem.status),
        },
      },
    );
  }

  return { ...workItem, status, updatedAt: now };
}

export function assignWorkItem(workItem: WorkItem, assigneeId: string | null, now: Date): WorkItem {
  if (workItem.assigneeId === assigneeId) return workItem;

  return { ...workItem, assigneeId, updatedAt: now };
}

export function changeWorkItemPriority(
  workItem: WorkItem,
  priority: Priority,
  now: Date,
): WorkItem {
  if (workItem.priority === priority) return workItem;

  return { ...workItem, priority, updatedAt: now };
}

/**
 * QA reports a failed test (§35, Milestone 11) — the same `TESTING -> FAILED`
 * transition `transitionWorkItem` already enforces, plus the retest counter
 * that transition alone has no reason to know about. A no-op call (already
 * `FAILED`) does not double-count.
 */
export function markWorkItemTestFailed(workItem: WorkItem, now: Date): WorkItem {
  if (workItem.status === 'FAILED') return workItem;

  const transitioned = transitionWorkItem(workItem, 'FAILED', now);
  return { ...transitioned, failedTestCount: transitioned.failedTestCount + 1 };
}

export interface UpdateWorkItemDetailsInput {
  title?: string;
  description?: string | null;
  dueAt?: Date | null;
}

export function updateWorkItemDetails(
  workItem: WorkItem,
  input: UpdateWorkItemDetailsInput,
  now: Date,
): WorkItem {
  if (Object.keys(input).length === 0) {
    throw validationError('No fields supplied to update', {
      code: 'work_item.empty_update',
    });
  }

  return {
    ...workItem,
    ...(input.title === undefined
      ? {}
      : { title: assertNonEmptyString(input.title, 'Title', { min: 3, max: 200 }) }),
    ...(input.description === undefined
      ? {}
      : { description: input.description === null ? null : input.description.trim() }),
    ...(input.dueAt === undefined ? {} : { dueAt: input.dueAt }),
    updatedAt: now,
  };
}

/** `READY_FOR_QA` -> `ready for QA`, for user-facing messages. */
function formatStatus(status: WorkItemStatus): string {
  return status === 'READY_FOR_QA' ? 'ready for QA' : status.toLowerCase().replaceAll('_', ' ');
}

/** Statuses that represent work no longer in flight. */
export const TERMINAL_STATUSES: readonly WorkItemStatus[] = ['DONE', 'CANCELLED'];

export function isTerminal(status: WorkItemStatus): boolean {
  return TERMINAL_STATUSES.includes(status);
}

/**
 * Attaches an external projection — a Jira issue, a GitHub PR — to a work
 * item (§11, §26, §50 idempotency). Adding the same link twice is a no-op:
 * an approval-execution retry that already linked the issue must not append
 * a duplicate entry.
 */
export function addExternalLink(workItem: WorkItem, link: ExternalLink, now: Date): WorkItem {
  const alreadyLinked = workItem.externalLinks.some(
    (existing) => existing.type === link.type && existing.externalId === link.externalId,
  );

  if (alreadyLinked) return workItem;

  return { ...workItem, externalLinks: [...workItem.externalLinks, link], updatedAt: now };
}
