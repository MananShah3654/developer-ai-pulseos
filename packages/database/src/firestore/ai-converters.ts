import type {
  AgentAction,
  AgentRun,
  AgentStep,
  Approval,
  ApprovalStatus,
  AuditLogEntry,
} from '@pulseos/domain';
import { Timestamp } from 'firebase-admin/firestore';

/**
 * Domain <-> Firestore mapping for AI orchestration (§25, §23, §24).
 *
 * Same contract as `work-converters.ts`. `AgentStep`/`AgentAction` are
 * embedded arrays (see `agent-run.ts`), so they round-trip as plain arrays of
 * maps rather than as their own converters.
 */

type Doc = Record<string, unknown>;

function toDate(value: unknown, field: string): Date {
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;

  throw new Error(`Expected a timestamp for ${field}, received ${typeof value}`);
}

function toOptionalDate(value: unknown, field: string): Date | null {
  return value === null || value === undefined ? null : toDate(value, field);
}

function toOptionalTimestamp(value: Date | null): Timestamp | null {
  return value === null ? null : Timestamp.fromDate(value);
}

function requireString(value: unknown, field: string): string {
  if (typeof value !== 'string') {
    throw new Error(`Expected a string for ${field}, received ${typeof value}`);
  }
  return value;
}

function optionalString(value: unknown): string | null {
  return value === null || value === undefined ? null : String(value);
}

function optionalNumber(value: unknown): number | null {
  return value === null || value === undefined ? null : Number(value);
}

export const agentRunConverter = {
  toDoc(run: AgentRun): Doc {
    return {
      organizationId: run.organizationId,
      userId: run.userId,
      agentName: run.agentName,
      modelProvider: run.modelProvider,
      promptVersion: run.promptVersion,
      inputSummary: run.inputSummary,
      steps: run.steps.map((step) => ({ ...step, at: Timestamp.fromDate(step.at) })),
      actions: run.actions.map((action) => ({ ...action, at: Timestamp.fromDate(action.at) })),
      status: run.status,
      result: run.result,
      errorMessage: run.errorMessage,
      inputTokens: run.inputTokens,
      outputTokens: run.outputTokens,
      estimatedCostUsd: run.estimatedCostUsd,
      latencyMs: run.latencyMs,
      createdAt: Timestamp.fromDate(run.createdAt),
      updatedAt: Timestamp.fromDate(run.updatedAt),
    };
  },

  fromDoc(id: string, doc: Doc): AgentRun {
    const steps = Array.isArray(doc['steps']) ? (doc['steps'] as Doc[]) : [];
    const actions = Array.isArray(doc['actions']) ? (doc['actions'] as Doc[]) : [];

    return {
      id,
      organizationId: requireString(doc['organizationId'], 'agentRun.organizationId'),
      userId: requireString(doc['userId'], 'agentRun.userId'),
      agentName: requireString(doc['agentName'], 'agentRun.agentName'),
      modelProvider: requireString(doc['modelProvider'], 'agentRun.modelProvider'),
      promptVersion: requireString(doc['promptVersion'], 'agentRun.promptVersion'),
      inputSummary: requireString(doc['inputSummary'], 'agentRun.inputSummary'),
      steps: steps.map(
        (step) =>
          ({ ...step, at: toDate(step['at'], 'agentRun.steps.at') }) as unknown as AgentStep,
      ),
      actions: actions.map(
        (action) =>
          ({
            ...action,
            at: toDate(action['at'], 'agentRun.actions.at'),
          }) as unknown as AgentAction,
      ),
      status: requireString(doc['status'], 'agentRun.status') as AgentRun['status'],
      result: optionalString(doc['result']),
      errorMessage: optionalString(doc['errorMessage']),
      inputTokens: optionalNumber(doc['inputTokens']),
      outputTokens: optionalNumber(doc['outputTokens']),
      estimatedCostUsd: optionalNumber(doc['estimatedCostUsd']),
      latencyMs: optionalNumber(doc['latencyMs']),
      createdAt: toDate(doc['createdAt'], 'agentRun.createdAt'),
      updatedAt: toDate(doc['updatedAt'], 'agentRun.updatedAt'),
    };
  },
};

export const approvalConverter = {
  toDoc(approval: Approval): Doc {
    return {
      organizationId: approval.organizationId,
      actionType: approval.actionType,
      requestedByAgent: approval.requestedByAgent,
      agentRunId: approval.agentRunId,
      targetType: approval.targetType,
      targetId: approval.targetId,
      payload: approval.payload,
      status: approval.status,
      requestedAt: Timestamp.fromDate(approval.requestedAt),
      resolvedAt: toOptionalTimestamp(approval.resolvedAt),
      resolvedByUserId: approval.resolvedByUserId,
      executedAt: toOptionalTimestamp(approval.executedAt),
      executionResult: approval.executionResult,
    };
  },

  fromDoc(id: string, doc: Doc): Approval {
    return {
      id,
      organizationId: requireString(doc['organizationId'], 'approval.organizationId'),
      actionType: requireString(doc['actionType'], 'approval.actionType'),
      requestedByAgent: requireString(doc['requestedByAgent'], 'approval.requestedByAgent'),
      agentRunId: requireString(doc['agentRunId'], 'approval.agentRunId'),
      targetType: requireString(doc['targetType'], 'approval.targetType'),
      targetId: optionalString(doc['targetId']),
      payload: doc['payload'] ?? null,
      status: requireString(doc['status'], 'approval.status') as ApprovalStatus,
      requestedAt: toDate(doc['requestedAt'], 'approval.requestedAt'),
      resolvedAt: toOptionalDate(doc['resolvedAt'], 'approval.resolvedAt'),
      resolvedByUserId: optionalString(doc['resolvedByUserId']),
      executedAt: toOptionalDate(doc['executedAt'], 'approval.executedAt'),
      executionResult: doc['executionResult'] ?? null,
    };
  },
};

export const auditLogEntryConverter = {
  toDoc(entry: AuditLogEntry): Doc {
    return {
      organizationId: entry.organizationId,
      userId: entry.userId,
      agentRunId: entry.agentRunId,
      agentName: entry.agentName,
      actionType: entry.actionType,
      targetType: entry.targetType,
      targetId: entry.targetId,
      toolName: entry.toolName,
      approvalId: entry.approvalId,
      result: entry.result,
      detail: entry.detail,
      correlationId: entry.correlationId,
      timestamp: Timestamp.fromDate(entry.timestamp),
    };
  },

  fromDoc(id: string, doc: Doc): AuditLogEntry {
    return {
      id,
      organizationId: requireString(doc['organizationId'], 'auditLog.organizationId'),
      userId: optionalString(doc['userId']),
      agentRunId: optionalString(doc['agentRunId']),
      agentName: optionalString(doc['agentName']),
      actionType: requireString(doc['actionType'], 'auditLog.actionType'),
      targetType: requireString(doc['targetType'], 'auditLog.targetType'),
      targetId: optionalString(doc['targetId']),
      toolName: optionalString(doc['toolName']),
      approvalId: optionalString(doc['approvalId']),
      result: requireString(doc['result'], 'auditLog.result') as AuditLogEntry['result'],
      detail: optionalString(doc['detail']),
      correlationId: requireString(doc['correlationId'], 'auditLog.correlationId'),
      timestamp: toDate(doc['timestamp'], 'auditLog.timestamp'),
    };
  },
};
