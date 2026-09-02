import { z } from 'zod';

/**
 * AI-suggested test scenarios (§35, Milestone 11) — suggestions only. QA
 * remains the decision-maker on pass/fail; nothing here writes anything.
 */
export const QaTestScenarioSchema = z.object({
  title: z.string().min(3),
  steps: z.array(z.string().min(1)).min(1),
  expectedResult: z.string().min(1),
});
export type QaTestScenario = z.infer<typeof QaTestScenarioSchema>;

export const QaTestScenariosResultSchema = z.object({
  scenarios: z.array(QaTestScenarioSchema).max(10),
});
export type QaTestScenariosResult = z.infer<typeof QaTestScenariosResultSchema>;