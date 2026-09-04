import type { EvalCategory, EvalDimension, EvalDimensionScore, EvalScenarioResult } from './types';

export const EVAL_DATASET_VERSION = 'eval-dataset.v1';

/**
 * The evaluation scorer (§81, Milestone 20) — combines one or more
 * per-dimension deterministic checks into one scenario result. A
 * scenario passes only if every dimension it declares passes; there is
 * no partial credit, matching the milestone's own "deterministic
 * assertions plus scored evaluation dimensions" framing rather than a
 * fuzzy aggregate score that could hide one real regression behind
 * several unrelated passes.
 */
export function scoreScenario(
  scenarioId: string,
  category: EvalCategory,
  scores: readonly EvalDimensionScore[],
): EvalScenarioResult {
  return { scenarioId, category, scores, passed: scores.every((score) => score.passed) };
}

export function dimension(dim: EvalDimension, passed: boolean, detail: string): EvalDimensionScore {
  return { dimension: dim, passed, detail };
}

/** Throws with every failed dimension's detail — a CI failure names exactly what regressed, not just "a test failed." */
export function assertScenarioPassed(result: EvalScenarioResult): void {
  if (result.passed) return;

  const failed = result.scores
    .filter((score) => !score.passed)
    .map((score) => `${score.dimension}: ${score.detail}`)
    .join('; ');

  throw new Error(`Evaluation scenario "${result.scenarioId}" (${result.category}) failed — ${failed}`);
}
