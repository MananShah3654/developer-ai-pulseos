import type { AgentJob, Checkpoint, RunAttempt } from '@pulseos/domain';
import { Timestamp } from 'firebase-admin/firestore';

/** Domain <-> Firestore mapping for the durable agent-job runtime (§76). Same contract as `agent-converters.ts`. */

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

function requireNumber(value: unknown, field: string): number {
  if (typeof value !== 'number') {
    throw new Error(`Expected a number for ${field}, received ${typeof value}`);
  }
  return value;
}

function attemptToDoc(attempt: RunAttempt): Doc {
  return {
    id: attempt.id,
    attemptNumber: attempt.attemptNumber,
    startedAt: Timestamp.fromDate(attempt.startedAt),
    endedAt: toOptionalTimestamp(attempt.endedAt),
    outcome: attempt.outcome,
    errorMessage: attempt.errorMessage,
  };
}

function attemptFromDoc(doc: Doc): RunAttempt {
  return {
    id: requireString(doc['id'], 'agentJob.attempts.id'),
    attemptNumber: requireNumber(doc['attemptNumber'], 'agentJob.attempts.attemptNumber'),
    startedAt: toDate(doc['startedAt'], 'agentJob.attempts.startedAt'),
    endedAt: toOptionalDate(doc['endedAt'], 'agentJob.attempts.endedAt'),
    outcome: (optionalString(doc['outcome']) as RunAttempt['outcome']) ?? null,
    errorMessage: optionalString(doc['errorMessage']),
  };
}

function checkpointToDoc(checkpoint: Checkpoint): Doc {
  return {
    id: checkpoint.id,
    label: checkpoint.label,
    data: { ...checkpoint.data },
    at: Timestamp.fromDate(checkpoint.at),
  };
}

function checkpointFromDoc(doc: Doc): Checkpoint {
  return {
    id: requireString(doc['id'], 'agentJob.checkpoints.id'),
    label: requireString(doc['label'], 'agentJob.checkpoints.label'),
    data: (doc['data'] as Record<string, unknown> | undefined) ?? {},
    at: toDate(doc['at'], 'agentJob.checkpoints.at'),
  };
}

export const agentJobConverter = {
  toDoc(job: AgentJob): Doc {
    return {
      organizationId: job.organizationId,
      jobType: job.jobType,
      payload: { ...job.payload },
      idempotencyKey: job.idempotencyKey,
      status: job.status,
      attempts: job.attempts.map(attemptToDoc),
      checkpoints: job.checkpoints.map(checkpointToDoc),
      maxAttempts: job.maxAttempts,
      leaseOwner: job.leaseOwner,
      leaseExpiresAt: toOptionalTimestamp(job.leaseExpiresAt),
      scheduledAt: Timestamp.fromDate(job.scheduledAt),
      correlationId: job.correlationId,
      approvalId: job.approvalId,
      agentRunId: job.agentRunId,
      result: job.result,
      errorMessage: job.errorMessage,
      createdAt: Timestamp.fromDate(job.createdAt),
      updatedAt: Timestamp.fromDate(job.updatedAt),
    };
  },

  fromDoc(id: string, doc: Doc): AgentJob {
    const attempts = Array.isArray(doc['attempts']) ? (doc['attempts'] as Doc[]) : [];
    const checkpoints = Array.isArray(doc['checkpoints']) ? (doc['checkpoints'] as Doc[]) : [];

    return {
      id,
      organizationId: requireString(doc['organizationId'], 'agentJob.organizationId'),
      jobType: requireString(doc['jobType'], 'agentJob.jobType'),
      payload: (doc['payload'] as Record<string, unknown> | undefined) ?? {},
      idempotencyKey: requireString(doc['idempotencyKey'], 'agentJob.idempotencyKey'),
      status: requireString(doc['status'], 'agentJob.status') as AgentJob['status'],
      attempts: attempts.map(attemptFromDoc),
      checkpoints: checkpoints.map(checkpointFromDoc),
      maxAttempts: requireNumber(doc['maxAttempts'], 'agentJob.maxAttempts'),
      leaseOwner: optionalString(doc['leaseOwner']),
      leaseExpiresAt: toOptionalDate(doc['leaseExpiresAt'], 'agentJob.leaseExpiresAt'),
      scheduledAt: toDate(doc['scheduledAt'], 'agentJob.scheduledAt'),
      correlationId: requireString(doc['correlationId'], 'agentJob.correlationId'),
      approvalId: optionalString(doc['approvalId']),
      agentRunId: optionalString(doc['agentRunId']),
      result: doc['result'] ?? null,
      errorMessage: optionalString(doc['errorMessage']),
      createdAt: toDate(doc['createdAt'], 'agentJob.createdAt'),
      updatedAt: toDate(doc['updatedAt'], 'agentJob.updatedAt'),
    };
  },
};
