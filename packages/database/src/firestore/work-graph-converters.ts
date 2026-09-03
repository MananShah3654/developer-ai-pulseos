import type { Outcome, TestRun, WorkRelation } from '@pulseos/domain';
import { Timestamp } from 'firebase-admin/firestore';

/** Domain <-> Firestore mapping for the unified work graph (§78). Same contract as `goal-converters.ts`. */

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

export const workRelationConverter = {
  toDoc(relation: WorkRelation): Doc {
    return {
      organizationId: relation.organizationId,
      projectId: relation.projectId,
      sourceType: relation.sourceType,
      sourceId: relation.sourceId,
      relationType: relation.relationType,
      targetType: relation.targetType,
      targetId: relation.targetId,
      provenance: relation.provenance,
      confidence: relation.confidence,
      validFrom: Timestamp.fromDate(relation.validFrom),
      validTo: toOptionalTimestamp(relation.validTo),
      createdByUserId: relation.createdByUserId,
      createdByAgentRunId: relation.createdByAgentRunId,
      createdAt: Timestamp.fromDate(relation.createdAt),
      updatedAt: Timestamp.fromDate(relation.updatedAt),
    };
  },

  fromDoc(id: string, doc: Doc): WorkRelation {
    return {
      id,
      organizationId: requireString(doc['organizationId'], 'workRelation.organizationId'),
      projectId: optionalString(doc['projectId']),
      sourceType: requireString(doc['sourceType'], 'workRelation.sourceType') as WorkRelation['sourceType'],
      sourceId: requireString(doc['sourceId'], 'workRelation.sourceId'),
      relationType: requireString(doc['relationType'], 'workRelation.relationType') as WorkRelation['relationType'],
      targetType: requireString(doc['targetType'], 'workRelation.targetType') as WorkRelation['targetType'],
      targetId: requireString(doc['targetId'], 'workRelation.targetId'),
      provenance: requireString(doc['provenance'], 'workRelation.provenance') as WorkRelation['provenance'],
      confidence: requireNumber(doc['confidence'], 'workRelation.confidence'),
      validFrom: toDate(doc['validFrom'], 'workRelation.validFrom'),
      validTo: toOptionalDate(doc['validTo'], 'workRelation.validTo'),
      createdByUserId: optionalString(doc['createdByUserId']),
      createdByAgentRunId: optionalString(doc['createdByAgentRunId']),
      createdAt: toDate(doc['createdAt'], 'workRelation.createdAt'),
      updatedAt: toDate(doc['updatedAt'], 'workRelation.updatedAt'),
    };
  },
};

export const testRunConverter = {
  toDoc(run: TestRun): Doc {
    return {
      organizationId: run.organizationId,
      workItemId: run.workItemId,
      result: run.result,
      notes: run.notes,
      testedByUserId: run.testedByUserId,
      occurredAt: Timestamp.fromDate(run.occurredAt),
    };
  },

  fromDoc(id: string, doc: Doc): TestRun {
    return {
      id,
      organizationId: requireString(doc['organizationId'], 'testRun.organizationId'),
      workItemId: requireString(doc['workItemId'], 'testRun.workItemId'),
      result: requireString(doc['result'], 'testRun.result') as TestRun['result'],
      notes: optionalString(doc['notes']),
      testedByUserId: requireString(doc['testedByUserId'], 'testRun.testedByUserId'),
      occurredAt: toDate(doc['occurredAt'], 'testRun.occurredAt'),
    };
  },
};

export const outcomeConverter = {
  toDoc(outcome: Outcome): Doc {
    return {
      organizationId: outcome.organizationId,
      workItemId: outcome.workItemId,
      releaseId: outcome.releaseId,
      description: outcome.description,
      result: outcome.result,
      recordedByUserId: outcome.recordedByUserId,
      measuredAt: Timestamp.fromDate(outcome.measuredAt),
    };
  },

  fromDoc(id: string, doc: Doc): Outcome {
    return {
      id,
      organizationId: requireString(doc['organizationId'], 'outcome.organizationId'),
      workItemId: requireString(doc['workItemId'], 'outcome.workItemId'),
      releaseId: optionalString(doc['releaseId']),
      description: requireString(doc['description'], 'outcome.description'),
      result: requireString(doc['result'], 'outcome.result') as Outcome['result'],
      recordedByUserId: requireString(doc['recordedByUserId'], 'outcome.recordedByUserId'),
      measuredAt: toDate(doc['measuredAt'], 'outcome.measuredAt'),
    };
  },
};
