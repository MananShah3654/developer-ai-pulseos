/**
 * The evaluation framework's own vocabulary (§81, Milestone 20) — the
 * milestone's own six scored dimensions, versioned so a future dataset
 * revision doesn't silently change what "v1" meant.
 */

export const EVAL_DIMENSIONS = [
  'GROUNDING',
  'TOOL_CHOICE',
  'PERMISSION_COMPLIANCE',
  'COMPLETENESS',
  'COST',
  'VERIFICATION',
] as const;
export type EvalDimension = (typeof EVAL_DIMENSIONS)[number];

export const EVAL_CATEGORIES = [
  'PLANNING',
  'SKILL_SELECTION',
  'EVIDENCE_GROUNDING',
  'DUPLICATE_PREVENTION',
  'BUG_EXTRACTION',
  'TOOL_USE',
  'CODING',
  'VERIFICATION',
  'REFUSAL_ESCALATION',
] as const;
export type EvalCategory = (typeof EVAL_CATEGORIES)[number];

export interface EvalDimensionScore {
  readonly dimension: EvalDimension;
  readonly passed: boolean;
  readonly detail: string;
}

export interface EvalScenarioResult {
  readonly scenarioId: string;
  readonly category: EvalCategory;
  readonly scores: readonly EvalDimensionScore[];
  readonly passed: boolean;
}
