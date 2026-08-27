import { z } from 'zod';

/**
 * Structured meeting extraction output (§20, §31, §13).
 *
 * `items` mirrors the document extraction shape but with timestamp-range
 * evidence instead of a page number. `commitments` is separate — per §13
 * "not every commitment becomes a task immediately," a commitment is a
 * distinct persisted record, not a `WorkItem` proposal.
 */
export const MeetingExtractedItemSchema = z.object({
  type: z.enum(['REQUIREMENT', 'ACTION', 'DECISION', 'RISK', 'BUG']),
  title: z.string().min(3),
  description: z.string(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).nullable(),
  dueAtIso: z.string().nullable(),
  timestampStartSeconds: z.number().min(0).nullable(),
  timestampEndSeconds: z.number().min(0).nullable(),
});
export type MeetingExtractedItem = z.infer<typeof MeetingExtractedItemSchema>;

export const MeetingCommitmentDraftSchema = z.object({
  personName: z.string().nullable(),
  text: z.string().min(3),
  /** ISO date, or null — never invented when the speaker didn't give one. */
  dueAtIso: z.string().nullable(),
  timestampStartSeconds: z.number().min(0).nullable(),
  timestampEndSeconds: z.number().min(0).nullable(),
});
export type MeetingCommitmentDraft = z.infer<typeof MeetingCommitmentDraftSchema>;

export const MeetingExtractionResultSchema = z.object({
  summary: z.string(),
  items: z.array(MeetingExtractedItemSchema),
  commitments: z.array(MeetingCommitmentDraftSchema),
  suggestedProjectName: z.string().nullable(),
});
export type MeetingExtractionResult = z.infer<typeof MeetingExtractionResultSchema>;
