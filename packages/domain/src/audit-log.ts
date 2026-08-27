/**
 * Audit Architecture (§24).
 *
 * A flat, append-only, immutable record. Every field named in §24 is
 * required except the ones that only apply to agent-initiated actions
 * (`agentRunId`, `agentName`, `approvalId`), which are `null` for a
 * human-initiated action. Never stores secrets or raw OAuth credentials.
 */

export const AUDIT_RESULTS = ['SUCCESS', 'FAILED', 'DENIED'] as const;
export type AuditResult = (typeof AUDIT_RESULTS)[number];

export interface AuditLogEntry {
  readonly id: string;
  readonly organizationId: string;
  readonly userId: string | null;

  readonly agentRunId: string | null;
  readonly agentName: string | null;

  readonly actionType: string;
  readonly targetType: string;
  readonly targetId: string | null;
  readonly toolName: string | null;
  readonly approvalId: string | null;

  readonly result: AuditResult;
  readonly detail: string | null;

  readonly correlationId: string;
  readonly timestamp: Date;
}

export interface CreateAuditLogEntryInput {
  id: string;
  organizationId: string;
  userId?: string | null;
  agentRunId?: string | null;
  agentName?: string | null;
  actionType: string;
  targetType: string;
  targetId?: string | null;
  toolName?: string | null;
  approvalId?: string | null;
  result: AuditResult;
  detail?: string | null;
  correlationId: string;
  now: Date;
}

export function createAuditLogEntry({
  id,
  organizationId,
  userId = null,
  agentRunId = null,
  agentName = null,
  actionType,
  targetType,
  targetId = null,
  toolName = null,
  approvalId = null,
  result,
  detail = null,
  correlationId,
  now,
}: CreateAuditLogEntryInput): AuditLogEntry {
  return {
    id,
    organizationId,
    userId,
    agentRunId,
    agentName,
    actionType,
    targetType,
    targetId,
    toolName,
    approvalId,
    result,
    detail,
    correlationId,
    timestamp: now,
  };
}
