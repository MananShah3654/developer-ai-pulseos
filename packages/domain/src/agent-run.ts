import { conflictError, validationError } from '@pulseos/shared';

/**
 * Agent Run Tracking (§25) and the Agent Execution Contract (§18).
 *
 * `AgentStep` and `AgentAction` are §10 domain entities in their own right,
 * but they are append-only children of exactly one `AgentRun` and are never
 * queried except through it — so they are embedded arrays on `AgentRun`
 * rather than separate top-level collections, the same choice already made
 * for `WorkItem.externalLinks`. This is what makes "every AI query is
 * already auditable" (Milestone 5's exit condition) a single document read.
 */

export const AGENT_RUN_STATUSES = ['RUNNING', 'COMPLETED', 'FAILED'] as const;
export type AgentRunStatus = (typeof AGENT_RUN_STATUSES)[number];

/** The contract from §18, enforced in code — this is the literal step order. */
export const AGENT_STEPS = [
  'OBSERVE',
  'UNDERSTAND',
  'PLAN',
  'AUTHORIZE',
  'POLICY_CHECK',
  'APPROVAL_IF_REQUIRED',
  'EXECUTE',
  'VERIFY',
  'AUDIT',
  'FOLLOW_UP',
] as const;
export type AgentStepName = (typeof AGENT_STEPS)[number];

export interface AgentStep {
  readonly step: AgentStepName;
  readonly summary: string;
  readonly at: Date;
}

export const AGENT_ACTION_RESULTS = ['SUCCESS', 'FAILED', 'PENDING_APPROVAL'] as const;
export type AgentActionResult = (typeof AGENT_ACTION_RESULTS)[number];

/** One tool call made during a run — the "tools called" field from §25. */
export interface AgentAction {
  readonly toolName: string;
  readonly actionType: string;
  readonly input: unknown;
  readonly output: unknown;
  readonly result: AgentActionResult;
  readonly approvalId: string | null;
  readonly durationMs: number;
  readonly at: Date;
}

export interface AgentRun {
  readonly id: string;
  readonly organizationId: string;
  readonly userId: string;

  readonly agentName: string;
  readonly modelProvider: string;
  readonly promptVersion: string;

  readonly inputSummary: string;
  readonly steps: readonly AgentStep[];
  readonly actions: readonly AgentAction[];

  readonly status: AgentRunStatus;
  /** The final natural-language answer, once COMPLETED. */
  readonly result: string | null;
  readonly errorMessage: string | null;

  /** Usage/cost tracking (§25) — populated by whichever provider ran. */
  readonly inputTokens: number | null;
  readonly outputTokens: number | null;
  readonly estimatedCostUsd: number | null;
  readonly latencyMs: number | null;

  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface StartAgentRunInput {
  id: string;
  organizationId: string;
  userId: string;
  agentName: string;
  modelProvider: string;
  promptVersion: string;
  inputSummary: string;
  now: Date;
}

export function startAgentRun({
  id,
  organizationId,
  userId,
  agentName,
  modelProvider,
  promptVersion,
  inputSummary,
  now,
}: StartAgentRunInput): AgentRun {
  return {
    id,
    organizationId,
    userId,
    agentName: agentName.trim(),
    modelProvider,
    promptVersion,
    inputSummary: inputSummary.trim(),
    steps: [],
    actions: [],
    status: 'RUNNING',
    result: null,
    errorMessage: null,
    inputTokens: null,
    outputTokens: null,
    estimatedCostUsd: null,
    latencyMs: null,
    createdAt: now,
    updatedAt: now,
  };
}

/** Steps are recorded strictly in §18 order — a skipped or reordered step is a bug, not data. */
export function recordAgentStep(
  run: AgentRun,
  step: AgentStepName,
  summary: string,
  at: Date,
): AgentRun {
  const expectedIndex = run.steps.length;
  const expectedStep = AGENT_STEPS[expectedIndex];

  if (run.status !== 'RUNNING') {
    throw conflictError(`Agent run ${run.id} is not running`, {
      code: 'agent_run.not_running',
      details: { runId: run.id, status: run.status },
    });
  }

  if (expectedStep === undefined || expectedStep !== step) {
    throw validationError(
      `Agent run ${run.id} expected step ${expectedStep ?? '(none — already complete)'}, got ${step}`,
      { code: 'agent_run.step_out_of_order', details: { runId: run.id, step, expectedStep } },
    );
  }

  return {
    ...run,
    steps: [...run.steps, { step, summary, at }],
    updatedAt: at,
  };
}

export function recordAgentAction(run: AgentRun, action: AgentAction): AgentRun {
  if (run.status !== 'RUNNING') {
    throw conflictError(`Agent run ${run.id} is not running`, {
      code: 'agent_run.not_running',
      details: { runId: run.id, status: run.status },
    });
  }

  return { ...run, actions: [...run.actions, action], updatedAt: action.at };
}

export interface CompleteAgentRunInput {
  result: string;
  now: Date;
  inputTokens?: number | null;
  outputTokens?: number | null;
  estimatedCostUsd?: number | null;
  latencyMs?: number | null;
}

export function completeAgentRun(run: AgentRun, input: CompleteAgentRunInput): AgentRun {
  if (run.status !== 'RUNNING') {
    throw conflictError(`Agent run ${run.id} is not running`, {
      code: 'agent_run.not_running',
      details: { runId: run.id, status: run.status },
    });
  }

  return {
    ...run,
    status: 'COMPLETED',
    result: input.result,
    inputTokens: input.inputTokens ?? null,
    outputTokens: input.outputTokens ?? null,
    estimatedCostUsd: input.estimatedCostUsd ?? null,
    latencyMs: input.latencyMs ?? null,
    updatedAt: input.now,
  };
}

export function failAgentRun(run: AgentRun, errorMessage: string, now: Date): AgentRun {
  if (run.status !== 'RUNNING') return run;

  return { ...run, status: 'FAILED', errorMessage, updatedAt: now };
}
