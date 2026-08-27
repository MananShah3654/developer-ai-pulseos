/**
 * Duplicate Detection (§27) — before any Jira `createIssue`.
 *
 * "MVP may use deterministic keyword/title similarity... do not require a
 * vector DB for V1" (§27). This is a plain token-overlap (Jaccard) score
 * over titles — no embeddings, no external calls, fully unit-testable.
 */

export const DUPLICATE_CONFIDENCES = ['HIGH', 'MEDIUM', 'LOW'] as const;
export type DuplicateConfidence = (typeof DUPLICATE_CONFIDENCES)[number];

export interface DuplicateCandidateSource {
  readonly source: 'INTERNAL_WORK_ITEM' | 'JIRA_ISSUE';
  readonly id: string;
  readonly title: string;
}

export interface DuplicateCandidate extends DuplicateCandidateSource {
  readonly score: number;
  readonly confidence: DuplicateConfidence;
}

const HIGH_THRESHOLD = 0.6;
const MEDIUM_THRESHOLD = 0.3;

function tokenize(text: string): readonly string[] {
  return text
    .toLowerCase()
    .replaceAll(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 2);
}

/** Jaccard similarity over title tokens — 0 (nothing shared) to 1 (identical token sets). */
export function titleSimilarity(a: string, b: string): number {
  const tokensA = new Set(tokenize(a));
  const tokensB = new Set(tokenize(b));

  if (tokensA.size === 0 || tokensB.size === 0) return 0;

  const intersectionSize = [...tokensA].filter((token) => tokensB.has(token)).length;
  const unionSize = new Set([...tokensA, ...tokensB]).size;

  return intersectionSize / unionSize;
}

function confidenceForScore(score: number): DuplicateConfidence | null {
  if (score >= HIGH_THRESHOLD) return 'HIGH';
  if (score >= MEDIUM_THRESHOLD) return 'MEDIUM';
  if (score > 0) return 'LOW';
  return null;
}

/**
 * Scores every candidate against a proposed title and returns only the ones
 * with any real overlap, worst-to-best... best-to-worst — highest confidence
 * first, so the UI's "possible duplicate" surfaces the strongest match.
 */
export function findDuplicateCandidates(
  proposedTitle: string,
  candidates: readonly DuplicateCandidateSource[],
): readonly DuplicateCandidate[] {
  return candidates
    .map((candidate) => ({ candidate, score: titleSimilarity(proposedTitle, candidate.title) }))
    .map(({ candidate, score }) => ({ candidate, score, confidence: confidenceForScore(score) }))
    .filter(
      (
        scored,
      ): scored is {
        candidate: DuplicateCandidateSource;
        score: number;
        confidence: DuplicateConfidence;
      } => scored.confidence !== null,
    )
    .sort((a, b) => b.score - a.score)
    .map(({ candidate, score, confidence }) => ({ ...candidate, score, confidence }));
}
