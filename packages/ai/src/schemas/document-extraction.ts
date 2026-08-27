import { z } from 'zod';

/**
 * Structured document extraction output (§20, §32).
 *
 * `items[].type` covers every category §32 names — requirements, actions,
 * decisions, risks, bugs — as one discriminated array rather than five
 * separate ones, matching `ExtractedItem`/`ExtractedItemType` in
 * `@pulseos/domain` exactly. `pageNumber` is what makes a proposal
 * "evidence-linked": every item traces back to the page it came from, or is
 * honestly `null` when the source (an image, or the deterministic mock
 * heuristic) genuinely can't attribute one.
 */
export const DocumentExtractedItemSchema = z.object({
  type: z.enum(['REQUIREMENT', 'ACTION', 'DECISION', 'RISK', 'BUG']),
  title: z.string().min(3),
  description: z.string(),
  pageNumber: z.number().int().min(1).nullable(),
});
export type DocumentExtractedItem = z.infer<typeof DocumentExtractedItemSchema>;

export const DocumentExtractionResultSchema = z.object({
  summary: z.string(),
  items: z.array(DocumentExtractedItemSchema),
  /** The AI's best guess at which project this belongs to, by name — matched against real projects afterward, never trusted as an id. */
  suggestedProjectName: z.string().nullable(),
});
export type DocumentExtractionResult = z.infer<typeof DocumentExtractionResultSchema>;
