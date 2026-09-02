/**
 * `Escalation` (§75, Milestone 14) — the one entity from the goal-planning
 * scope that stays a real, independent collection rather than an embedded
 * value object: an admin needs "every open escalation across every goal,"
 * the same cross-cutting query shape `Approval`/`AuditLogEntry` already
 * answer, which embedding inside one `Goal` document could not.
 */

export const ESCALATION_STATUSES = ['OPEN', 'RESOLVED'] as const;
export type EscalationStatus = (typeof ESCALATION_STATUSES)[number];

export interface Escalation {
  readonly id: string;
  readonly organizationId: string;
  readonly goalId: string;
  readonly plannedTaskId: string | null;
  readonly reason: string;
  readonly status: EscalationStatus;
  readonly createdAt: Date;
  readonly resolvedAt: Date | null;
  readonly resolvedByUserId: string | null;
}

export interface CreateEscalationInput {
  id: string;
  organizationId: string;
  goalId: string;
  plannedTaskId?: string | null;
  reason: string;
  now: Date;
}

export function createEscalation({
  id,
  organizationId,
  goalId,
  plannedTaskId = null,
  reason,
  now,
}: CreateEscalationInput): Escalation {
  return {
    id,
    organizationId,
    goalId,
    plannedTaskId,
    reason: reason.trim(),
    status: 'OPEN',
    createdAt: now,
    resolvedAt: null,
    resolvedByUserId: null,
  };
}

export function resolveEscalation(escalation: Escalation, resolvedByUserId: string, now: Date): Escalation {
  if (escalation.status === 'RESOLVED') return escalation;

  return { ...escalation, status: 'RESOLVED', resolvedAt: now, resolvedByUserId };
}
