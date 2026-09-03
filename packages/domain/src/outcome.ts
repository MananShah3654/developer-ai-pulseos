/**
 * `Outcome` (§78, Milestone 17) — did the delivered work achieve its
 * intended business result? Attached to a `WorkItem` (required) and
 * optionally a `Release` — `Release` (§2) never grew a real assignment
 * mechanism, and building one is a different feature than a provenance
 * graph, so `releaseId` stays nullable rather than blocking this on
 * release management.
 */

export const OUTCOME_RESULTS = ['POSITIVE', 'NEGATIVE', 'NEUTRAL', 'UNKNOWN'] as const;
export type OutcomeResult = (typeof OUTCOME_RESULTS)[number];

export function isOutcomeResult(value: unknown): value is OutcomeResult {
  return typeof value === 'string' && (OUTCOME_RESULTS as readonly string[]).includes(value);
}

export interface Outcome {
  readonly id: string;
  readonly organizationId: string;
  readonly workItemId: string;
  readonly releaseId: string | null;
  readonly description: string;
  readonly result: OutcomeResult;
  readonly recordedByUserId: string;
  readonly measuredAt: Date;
}

export interface CreateOutcomeInput {
  id: string;
  organizationId: string;
  workItemId: string;
  releaseId?: string | null;
  description: string;
  result: OutcomeResult;
  recordedByUserId: string;
  now: Date;
}

export function createOutcome({
  id,
  organizationId,
  workItemId,
  releaseId = null,
  description,
  result,
  recordedByUserId,
  now,
}: CreateOutcomeInput): Outcome {
  return { id, organizationId, workItemId, releaseId, description, result, recordedByUserId, measuredAt: now };
}
