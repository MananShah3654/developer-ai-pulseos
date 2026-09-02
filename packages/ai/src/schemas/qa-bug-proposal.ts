import { z } from 'zod';

/**
 * Structured output for a QA-reported test failure (§35, Milestone 11).
 *
 * `expectedBehavior`/`actualBehavior` are nullable rather than required —
 * the tester's plain-language report does not always state both explicitly,
 * and a schema that required them would force the model to invent one
 * rather than leave it null, which is exactly what §20's "never invent"
 * rule forbids.
 */
export const QaBugProposalSchema = z.object({
  title: z.string().min(3),
  description: z.string().min(1),
  stepsToReproduce: z.array(z.string().min(1)).min(1),
  expectedBehavior: z.string().nullable(),
  actualBehavior: z.string().nullable(),
  severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
  confidence: z.number().min(0).max(1),
});
export type QaBugProposal = z.infer<typeof QaBugProposalSchema>;