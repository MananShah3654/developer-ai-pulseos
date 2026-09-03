import type { ChangedFile, CodingRun, CodingRunStep } from '@pulseos/domain';
import { Timestamp } from 'firebase-admin/firestore';

/** Domain <-> Firestore mapping for coding runs (§77). Same contract as `agent-job-converters.ts`. */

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
  return typeof value === 'number' ? value : null;
}

function requireNumber(value: unknown, field: string): number {
  if (typeof value !== 'number') {
    throw new Error(`Expected a number for ${field}, received ${typeof value}`);
  }
  return value;
}

function stepToDoc(step: CodingRunStep): Doc {
  return {
    id: step.id,
    type: step.type,
    description: step.description,
    command: step.command,
    exitCode: step.exitCode,
    durationMs: step.durationMs,
    outputPreview: step.outputPreview,
    artifactRef: step.artifactRef,
    occurredAt: Timestamp.fromDate(step.occurredAt),
  };
}

function stepFromDoc(doc: Doc): CodingRunStep {
  return {
    id: requireString(doc['id'], 'codingRun.steps.id'),
    type: requireString(doc['type'], 'codingRun.steps.type') as CodingRunStep['type'],
    description: requireString(doc['description'], 'codingRun.steps.description'),
    command: optionalString(doc['command']),
    exitCode: optionalNumber(doc['exitCode']),
    durationMs: requireNumber(doc['durationMs'], 'codingRun.steps.durationMs'),
    outputPreview: requireString(doc['outputPreview'], 'codingRun.steps.outputPreview'),
    artifactRef: optionalString(doc['artifactRef']),
    occurredAt: toDate(doc['occurredAt'], 'codingRun.steps.occurredAt'),
  };
}

function changedFileToDoc(file: ChangedFile): Doc {
  return {
    path: file.path,
    changeType: file.changeType,
    insertions: file.insertions,
    deletions: file.deletions,
  };
}

function changedFileFromDoc(doc: Doc): ChangedFile {
  return {
    path: requireString(doc['path'], 'codingRun.changedFiles.path'),
    changeType: requireString(doc['changeType'], 'codingRun.changedFiles.changeType') as ChangedFile['changeType'],
    insertions: requireNumber(doc['insertions'], 'codingRun.changedFiles.insertions'),
    deletions: requireNumber(doc['deletions'], 'codingRun.changedFiles.deletions'),
  };
}

export const codingRunConverter = {
  toDoc(run: CodingRun): Doc {
    return {
      organizationId: run.organizationId,
      workItemId: run.workItemId,
      agentDefinitionId: run.agentDefinitionId,
      repositoryId: run.repositoryId,
      agentJobId: run.agentJobId,
      branchName: run.branchName,
      baseBranch: run.baseBranch,
      status: run.status,
      steps: run.steps.map(stepToDoc),
      changedFiles: run.changedFiles.map(changedFileToDoc),
      diffSummary: run.diffSummary,
      commitSha: run.commitSha,
      pullRequestNumber: run.pullRequestNumber,
      pullRequestUrl: run.pullRequestUrl,
      approvalId: run.approvalId,
      errorMessage: run.errorMessage,
      createdByUserId: run.createdByUserId,
      createdAt: Timestamp.fromDate(run.createdAt),
      updatedAt: Timestamp.fromDate(run.updatedAt),
      startedAt: toOptionalTimestamp(run.startedAt),
      completedAt: toOptionalTimestamp(run.completedAt),
    };
  },

  fromDoc(id: string, doc: Doc): CodingRun {
    const steps = Array.isArray(doc['steps']) ? (doc['steps'] as Doc[]) : [];
    const changedFiles = Array.isArray(doc['changedFiles']) ? (doc['changedFiles'] as Doc[]) : [];

    return {
      id,
      organizationId: requireString(doc['organizationId'], 'codingRun.organizationId'),
      workItemId: requireString(doc['workItemId'], 'codingRun.workItemId'),
      agentDefinitionId: requireString(doc['agentDefinitionId'], 'codingRun.agentDefinitionId'),
      repositoryId: requireString(doc['repositoryId'], 'codingRun.repositoryId'),
      agentJobId: optionalString(doc['agentJobId']),
      branchName: requireString(doc['branchName'], 'codingRun.branchName'),
      baseBranch: requireString(doc['baseBranch'], 'codingRun.baseBranch'),
      status: requireString(doc['status'], 'codingRun.status') as CodingRun['status'],
      steps: steps.map(stepFromDoc),
      changedFiles: changedFiles.map(changedFileFromDoc),
      diffSummary: optionalString(doc['diffSummary']),
      commitSha: optionalString(doc['commitSha']),
      pullRequestNumber: optionalNumber(doc['pullRequestNumber']),
      pullRequestUrl: optionalString(doc['pullRequestUrl']),
      approvalId: optionalString(doc['approvalId']),
      errorMessage: optionalString(doc['errorMessage']),
      createdByUserId: requireString(doc['createdByUserId'], 'codingRun.createdByUserId'),
      createdAt: toDate(doc['createdAt'], 'codingRun.createdAt'),
      updatedAt: toDate(doc['updatedAt'], 'codingRun.updatedAt'),
      startedAt: toOptionalDate(doc['startedAt'], 'codingRun.startedAt'),
      completedAt: toOptionalDate(doc['completedAt'], 'codingRun.completedAt'),
    };
  },
};
