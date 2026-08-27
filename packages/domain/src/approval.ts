import { conflictError } from '@pulseos/shared';

/**
 * The Approval Model (§23).
 *
 * "Approval execution must be idempotent" (§23) is enforced structurally
 * here, not by convention at each call site: `markApprovalExecuted` can only
 * be called once — a second call is a conflict, not a silent no-op — and
 * `executionResult`/`executedAt` (extensions beyond §23's illustrative shape)
 * are exactly what a caller checks *before* attempting to execute, so a
 * retried approval-execution finds the cached result instead of writing
 * again (§50).
 */

export const APPROVAL_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'EXPIRED'] as const;
export type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];

export interface Approval {
  readonly id: string;
  readonly organizationId: string;

  readonly actionType: string;
  readonly requestedByAgent: string;
  readonly agentRunId: string;

  readonly targetType: string;
  readonly targetId: string | null;

  readonly payload: unknown;

  readonly status: ApprovalStatus;

  readonly requestedAt: Date;
  readonly resolvedAt: Date | null;
  readonly resolvedByUserId: string | null;

  /** Set once, the first time this approval's action actually runs (§50). */
  readonly executedAt: Date | null;
  readonly executionResult: unknown;
}

export interface RequestApprovalInput {
  id: string;
  organizationId: string;
  actionType: string;
  requestedByAgent: string;
  agentRunId: string;
  targetType: string;
  targetId?: string | null;
  payload: unknown;
  now: Date;
}

export function requestApproval({
  id,
  organizationId,
  actionType,
  requestedByAgent,
  agentRunId,
  targetType,
  targetId = null,
  payload,
  now,
}: RequestApprovalInput): Approval {
  return {
    id,
    organizationId,
    actionType,
    requestedByAgent,
    agentRunId,
    targetType,
    targetId,
    payload,
    status: 'PENDING',
    requestedAt: now,
    resolvedAt: null,
    resolvedByUserId: null,
    executedAt: null,
    executionResult: null,
  };
}

function assertPending(approval: Approval): void {
  if (approval.status !== 'PENDING') {
    throw conflictError(`Approval ${approval.id} is already ${approval.status}`, {
      code: 'approval.not_pending',
      userMessage: 'This request has already been resolved.',
      details: { approvalId: approval.id, status: approval.status },
    });
  }
}

export function approveApproval(approval: Approval, resolvedByUserId: string, now: Date): Approval {
  assertPending(approval);

  return { ...approval, status: 'APPROVED', resolvedAt: now, resolvedByUserId };
}

export function rejectApproval(approval: Approval, resolvedByUserId: string, now: Date): Approval {
  assertPending(approval);

  return { ...approval, status: 'REJECTED', resolvedAt: now, resolvedByUserId };
}

export function expireApproval(approval: Approval, now: Date): Approval {
  assertPending(approval);

  return { ...approval, status: 'EXPIRED', resolvedAt: now, resolvedByUserId: null };
}

/**
 * Records that an approved action actually executed. Called at most once per
 * approval — a second attempt means a caller skipped the idempotency check
 * it was supposed to make before executing, so this refuses loudly rather
 * than silently overwriting the first result.
 */
export function markApprovalExecuted(approval: Approval, result: unknown, now: Date): Approval {
  if (approval.status !== 'APPROVED') {
    throw conflictError(`Approval ${approval.id} is not approved`, {
      code: 'approval.not_approved',
      details: { approvalId: approval.id, status: approval.status },
    });
  }

  if (approval.executedAt !== null) {
    throw conflictError(`Approval ${approval.id} has already executed`, {
      code: 'approval.already_executed',
      details: { approvalId: approval.id, executedAt: approval.executedAt },
    });
  }

  return { ...approval, executedAt: now, executionResult: result };
}

export function isResolved(approval: Approval): boolean {
  return approval.status !== 'PENDING';
}
