import { z } from 'zod';

/**
 * A proposed `TaskPlan` (§75, Milestone 14) — AI-structured output, always
 * `PROPOSED` until a human reviews and decides it. `dependsOnTaskIndices`
 * references earlier tasks by their position in `tasks` (0-indexed, must be
 * less than the task's own index — no forward or self references, which
 * would make a dependency graph impossible to schedule).
 */
export const GoalPlanTaskSchema = z.object({
  title: z.string().min(3),
  description: z.string().min(1),
  dependsOnTaskIndices: z.array(z.number().int().min(0)),
  requiredSkillNames: z.array(z.string()),
});
export type GoalPlanTask = z.infer<typeof GoalPlanTaskSchema>;

export const GoalPlanSchema = z.object({
  tasks: z.array(GoalPlanTaskSchema).min(1).max(20),
  assumptions: z.array(z.string()),
  risks: z.array(z.string()),
  estimatedCostUsd: z.number().min(0).nullable(),
});
export type GoalPlan = z.infer<typeof GoalPlanSchema>;
