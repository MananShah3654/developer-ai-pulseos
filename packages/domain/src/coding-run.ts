import { conflictError } from '@pulseos/shared';

/**
 * `CodingRun` (§77, Milestone 16) — the record of one Developer Agent
 * assignment executing in an isolated workspace: which branch, what it did
 * there, what it changed, and (if it got that far) the resulting pull
 * request. Execution mechanics (leasing, retries, checkpoints) stay on
 * Milestone 15's `AgentJob` — this entity is the coding-specific evidence
 * a `codingAssignment.execute` job produces, one collection instead of the
 * milestone's literal "session/commands/tool calls/changed files/logs/test
 * results/artifacts" list, same folding reasoning as `AgentRun.steps` and
 * `AgentJob.checkpoints`.
 */

export const CODING_RUN_STATUSES = [
  'PENDING',
  'PROVISIONING',
  'RUNNING',
  'AWAITING_APPROVAL',
  'PR_PROPOSED',
  'FAILED',
  'CANCELLED',
  'TIMED_OUT',
] as const;
export type CodingRunStatus = (typeof CODING_RUN_STATUSES)[number];

export const CODING_RUN_STEP_TYPES = [
  'PLAN',
  'FILE_CHANGE',
  'COMMAND',
  'TEST_RUN',
  'SECURITY_SCAN',
] as const;
export type CodingRunStepType = (typeof CODING_RUN_STEP_TYPES)[number];

export interface CodingRunStep {
  readonly id: string;
  readonly type: CodingRunStepType;
  readonly description: string;
  readonly command: string | null;
  readonly exitCode: number | null;
  readonly durationMs: number;
  /** Truncated, secret-redacted preview — the full capture lives in `ObjectStorage` at `artifactRef`, never inline here. */
  readonly outputPreview: string;
  readonly artifactRef: string | null;
  readonly occurredAt: Date;
}

export const CHANGED_FILE_TYPES = ['ADDED', 'MODIFIED', 'DELETED'] as const;
export type ChangedFileType = (typeof CHANGED_FILE_TYPES)[number];

export interface ChangedFile {
  readonly path: string;
  readonly changeType: ChangedFileType;
  readonly insertions: number;
  readonly deletions: number;
}

export interface CodingRun {
  readonly id: string;
  readonly organizationId: string;
  readonly workItemId: string;
  readonly agentDefinitionId: string;
  readonly repositoryId: string;
  readonly agentJobId: string | null;
  readonly branchName: string;
  readonly baseBranch: string;
  readonly status: CodingRunStatus;
  readonly steps: readonly CodingRunStep[];
  readonly changedFiles: readonly ChangedFile[];
  readonly diffSummary: string | null;
  readonly commitSha: string | null;
  readonly pullRequestNumber: number | null;
  readonly pullRequestUrl: string | null;
  readonly approvalId: string | null;
  readonly errorMessage: string | null;
  readonly createdByUserId: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly startedAt: Date | null;
  readonly completedAt: Date | null;
}

export interface CreateCodingRunInput {
  id: string;
  organizationId: string;
  workItemId: string;
  agentDefinitionId: string;
  repositoryId: string;
  branchName: string;
  baseBranch: string;
  createdByUserId: string;
  now: Date;
}

export function createCodingRun({
  id,
  organizationId,
  workItemId,
  agentDefinitionId,
  repositoryId,
  branchName,
  baseBranch,
  createdByUserId,
  now,
}: CreateCodingRunInput): CodingRun {
  return {
    id,
    organizationId,
    workItemId,
    agentDefinitionId,
    repositoryId,
    agentJobId: null,
    branchName,
    baseBranch,
    status: 'PENDING',
    steps: [],
    changedFiles: [],
    diffSummary: null,
    commitSha: null,
    pullRequestNumber: null,
    pullRequestUrl: null,
    approvalId: null,
    errorMessage: null,
    createdByUserId,
    createdAt: now,
    updatedAt: now,
    startedAt: null,
    completedAt: null,
  };
}

/**
 * Allowed status transitions — a run is a single attempt's story, not a
 * retryable state machine of its own (`AgentJob` already owns retries), so
 * every terminal state here really is terminal.
 */
const ALLOWED_TRANSITIONS: Record<CodingRunStatus, readonly CodingRunStatus[]> = {
  PENDING: ['PROVISIONING', 'CANCELLED', 'FAILED'],
  PROVISIONING: ['RUNNING', 'FAILED', 'CANCELLED', 'TIMED_OUT'],
  RUNNING: ['AWAITING_APPROVAL', 'PR_PROPOSED', 'FAILED', 'CANCELLED', 'TIMED_OUT'],
  AWAITING_APPROVAL: ['PR_PROPOSED', 'CANCELLED', 'FAILED'],
  PR_PROPOSED: [],
  FAILED: [],
  CANCELLED: [],
  TIMED_OUT: [],
};

export function allowedCodingRunTransitionsFrom(status: CodingRunStatus): readonly CodingRunStatus[] {
  return ALLOWED_TRANSITIONS[status];
}

export function transitionCodingRun(run: CodingRun, to: CodingRunStatus, now: Date): CodingRun {
  if (!ALLOWED_TRANSITIONS[run.status].includes(to)) {
    throw conflictError(`Cannot move coding run ${run.id} from ${run.status} to ${to}`, {
      code: 'coding_run.invalid_transition',
      details: { codingRunId: run.id, from: run.status, to },
    });
  }

  const startedAt = run.startedAt ?? (to === 'RUNNING' ? now : run.startedAt);
  const completedAt =
    to === 'PR_PROPOSED' || to === 'FAILED' || to === 'CANCELLED' || to === 'TIMED_OUT'
      ? now
      : run.completedAt;

  return { ...run, status: to, startedAt, completedAt, updatedAt: now };
}

export function recordCodingRunStep(run: CodingRun, step: CodingRunStep, now: Date): CodingRun {
  return { ...run, steps: [...run.steps, step], updatedAt: now };
}

export function recordChangedFiles(run: CodingRun, changedFiles: readonly ChangedFile[], now: Date): CodingRun {
  return { ...run, changedFiles, updatedAt: now };
}

export function attachAgentJob(run: CodingRun, agentJobId: string, now: Date): CodingRun {
  return { ...run, agentJobId, updatedAt: now };
}

export interface ProposePullRequestInput {
  commitSha: string;
  pullRequestNumber: number;
  pullRequestUrl: string;
  diffSummary: string;
}

export function proposePullRequestForCodingRun(
  run: CodingRun,
  input: ProposePullRequestInput,
  now: Date,
): CodingRun {
  const withPr: CodingRun = {
    ...run,
    commitSha: input.commitSha,
    pullRequestNumber: input.pullRequestNumber,
    pullRequestUrl: input.pullRequestUrl,
    diffSummary: input.diffSummary,
  };

  return transitionCodingRun(withPr, 'PR_PROPOSED', now);
}

export function requestCodingRunApproval(run: CodingRun, approvalId: string, now: Date): CodingRun {
  const withApproval: CodingRun = { ...run, approvalId };
  return transitionCodingRun(withApproval, 'AWAITING_APPROVAL', now);
}

export function failCodingRun(run: CodingRun, errorMessage: string, now: Date): CodingRun {
  const withError: CodingRun = { ...run, errorMessage };
  return transitionCodingRun(withError, 'FAILED', now);
}

export function cancelCodingRun(run: CodingRun, now: Date): CodingRun {
  return transitionCodingRun(run, 'CANCELLED', now);
}
