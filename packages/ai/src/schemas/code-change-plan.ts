import { z } from 'zod';

/**
 * A proposed code change (§77, Milestone 16) — AI-structured output, never
 * applied to a real workspace until the deterministic executor
 * (`workers/event-processing/src/coding-run-executor.ts`) writes these
 * exact files to disk. Deliberately small: `files` is capped at 5, matching
 * the milestone's own exit condition ("makes a small valid change") — this
 * proposes an implementation, not a whole feature.
 */
export const CodeChangeFileSchema = z.object({
  path: z.string().min(1),
  content: z.string(),
  changeType: z.enum(['ADDED', 'MODIFIED', 'DELETED']),
});
export type CodeChangeFile = z.infer<typeof CodeChangeFileSchema>;

export const CodeChangePlanSchema = z.object({
  files: z.array(CodeChangeFileSchema).min(1).max(5),
  commitMessage: z.string().min(3),
  summary: z.string().min(1),
  risks: z.array(z.string()),
});
export type CodeChangePlan = z.infer<typeof CodeChangePlanSchema>;
