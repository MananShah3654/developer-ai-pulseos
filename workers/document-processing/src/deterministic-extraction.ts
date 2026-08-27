import type { DocumentExtractedItem, DocumentExtractionResult } from '@pulseos/ai';

/**
 * What runs with no model configured: the mock provider validates and
 * passes this straight through (`MockAIModelProvider`'s doc comment), so
 * this is also the honest floor for real providers — sentences matched by
 * keyword against §32's own extraction categories, each tagged with the
 * real page it came from. It invents no content and no page number: a
 * sentence's page is exactly the page it was found on.
 */

const KEYWORD_RULES: readonly { pattern: RegExp; type: DocumentExtractedItem['type'] }[] = [
  { pattern: /\b(must|shall|should|required? to|needs? to)\b/i, type: 'REQUIREMENT' },
  { pattern: /\b(bug|defect|broken|fails?|failing|error)\b/i, type: 'BUG' },
  { pattern: /\b(risk|concern|may cause|could result|likely to)\b/i, type: 'RISK' },
  { pattern: /\b(decided|decision|agreed|we will|has been approved)\b/i, type: 'DECISION' },
  { pattern: /\b(action item|to-?do|follow[- ]up|next step)\b/i, type: 'ACTION' },
];

const MAX_ITEMS = 20;
const MIN_SENTENCE_LENGTH = 15;
const SUMMARY_MAX_LENGTH = 300;

function sentencesOf(pageText: string): readonly string[] {
  return pageText
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length >= MIN_SENTENCE_LENGTH);
}

export function buildDeterministicExtraction(pages: readonly string[]): DocumentExtractionResult {
  const fullText = pages.join('\n').trim();
  const summary =
    fullText.length > 0 ? fullText.slice(0, SUMMARY_MAX_LENGTH) : 'No extractable text found.';

  const items: DocumentExtractedItem[] = [];

  outer: for (const [pageIndex, pageText] of pages.entries()) {
    for (const sentence of sentencesOf(pageText)) {
      for (const rule of KEYWORD_RULES) {
        if (!rule.pattern.test(sentence)) continue;

        items.push({
          type: rule.type,
          title: sentence.slice(0, 120),
          description: sentence,
          pageNumber: pageIndex + 1,
        });

        if (items.length >= MAX_ITEMS) break outer;
        break;
      }
    }
  }

  return { summary, items, suggestedProjectName: null };
}
