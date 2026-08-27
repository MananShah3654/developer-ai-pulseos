import { z } from 'zod';

/**
 * The §20 example schema, verbatim: structured output for any AI-proposed
 * work item. `work.createProposal` (§21) only ever produces this shape —
 * never a WorkItem write. Turning a proposal into a real WorkItem is a
 * separate, human-reviewed step (§22: "prepare proposed tasks" is
 * auto-allowed; actually creating one is not what this schema does).
 */
export const ProposedWorkItemSchema = z.object({
  type: z.enum(['TASK', 'BUG', 'FEATURE', 'REQUIREMENT', 'FOLLOW_UP']),
  title: z.string().min(3),
  description: z.string(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
  suggestedAssigneeId: z.string().nullable(),
  dueAt: z.string().nullable(),
  confidence: z.number().min(0).max(1),
  evidence: z.array(
    z.object({
      sourceType: z.enum(['MEETING', 'DOCUMENT', 'CHAT', 'CLIENT_FEEDBACK']),
      sourceId: z.string(),
      timestampStartSeconds: z.number().optional(),
      timestampEndSeconds: z.number().optional(),
      pageNumber: z.number().optional(),
    }),
  ),
});

export type ProposedWorkItem = z.infer<typeof ProposedWorkItemSchema>;
