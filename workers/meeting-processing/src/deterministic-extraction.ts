import type {
  MeetingCommitmentDraft,
  MeetingExtractedItem,
  MeetingExtractionResult,
} from '@pulseos/ai';
import type { TranscriptSegment } from '@pulseos/ai';

/**
 * What runs with no model configured — the mock provider validates and
 * passes this straight through (`MockAIModelProvider`'s doc comment), same
 * pattern as `workers/document-processing`'s deterministic draft. Keyword
 * rules classify each transcript segment; a commitment pattern separately
 * catches "<Name> will <do something>"-shaped sentences. Both are honest
 * about their limits — a real provider, given the same transcript, can do
 * much better.
 */

const ITEM_KEYWORD_RULES: readonly { pattern: RegExp; type: MeetingExtractedItem['type'] }[] = [
  { pattern: /\b(must|shall|should|required? to|needs? to)\b/i, type: 'REQUIREMENT' },
  { pattern: /\b(bug|defect|broken|fails?|failing|error)\b/i, type: 'BUG' },
  { pattern: /\b(risk|concern|may cause|could result|blocked|blocker)\b/i, type: 'RISK' },
  { pattern: /\b(decided|decision|agreed|has been approved)\b/i, type: 'DECISION' },
  { pattern: /\b(action item|to-?do|follow[- ]up|next step)\b/i, type: 'ACTION' },
];

/** "Manish will finish the refund API today." — captures the person and the commitment text. */
const COMMITMENT_PATTERN = /\b([A-Z][a-z]+)\s+will\s+(.+)/;

const URGENCY_PATTERN = /\b(critical|urgent|asap|production down|customers? affected)\b/i;

const MAX_ITEMS = 20;
const MAX_COMMITMENTS = 10;
const SUMMARY_MAX_LENGTH = 300;

/** "today"/"tomorrow" only — real date parsing needs a library this small heuristic doesn't warrant. */
function inferDueAtIso(text: string, now: Date): string | null {
  if (/\btoday\b/i.test(text)) {
    const dueAt = new Date(now);
    dueAt.setHours(23, 59, 0, 0);
    return dueAt.toISOString();
  }

  if (/\btomorrow\b/i.test(text)) {
    const dueAt = new Date(now);
    dueAt.setDate(dueAt.getDate() + 1);
    dueAt.setHours(23, 59, 0, 0);
    return dueAt.toISOString();
  }

  return null;
}

export function buildDeterministicMeetingExtraction(
  segments: readonly TranscriptSegment[],
  now: Date = new Date(),
): MeetingExtractionResult {
  const fullText = segments
    .map((segment) => segment.text)
    .join(' ')
    .trim();
  const summary =
    fullText.length > 0 ? fullText.slice(0, SUMMARY_MAX_LENGTH) : 'No transcript content found.';

  const items: MeetingExtractedItem[] = [];
  const commitments: MeetingCommitmentDraft[] = [];

  for (const segment of segments) {
    if (items.length < MAX_ITEMS) {
      for (const rule of ITEM_KEYWORD_RULES) {
        if (!rule.pattern.test(segment.text)) continue;

        items.push({
          type: rule.type,
          title: segment.text.slice(0, 120),
          description: segment.text,
          priority: URGENCY_PATTERN.test(segment.text) ? 'CRITICAL' : null,
          dueAtIso: inferDueAtIso(segment.text, now),
          timestampStartSeconds: segment.startSeconds,
          timestampEndSeconds: segment.endSeconds,
        });
        break;
      }
    }

    if (commitments.length < MAX_COMMITMENTS) {
      const match = COMMITMENT_PATTERN.exec(segment.text);

      if (match !== null) {
        commitments.push({
          personName: match[1] ?? null,
          text: segment.text,
          dueAtIso: inferDueAtIso(segment.text, now),
          timestampStartSeconds: segment.startSeconds,
          timestampEndSeconds: segment.endSeconds,
        });
      }
    }
  }

  return { summary, items, commitments, suggestedProjectName: null };
}
