import { conflictError } from '@pulseos/shared';

import { assertNonEmptyString } from './validation';

/**
 * `Goal`/`TaskPlan` (§75, Milestone 14) — a business outcome, decomposed
 * into a dependency-aware, human-approved plan. Planning never executes
 * anything; a `TaskPlan`, even approved, is still just data until
 * Milestone 15's durable runtime actually runs an assignment.
 *
 * Three real collections, not eight — `PlannedTask`/`TaskDependency`/
 * `AgentAssignment` are embedded on `TaskPlan`, `VerificationCriterion` on
 * `Goal`, the same choice this codebase already made for `AgentStep` on
 * `AgentRun` and `MeetingSegment` on `Meeting` (§14). `Escalation` stays a
 * real, independent collection — see `escalation.ts`.
 */

export const GOAL_STATUSES = [
  'DRAFT',
  'PLANNING',
  'PLANNED',
  'APPROVED',
  'IN_PROGRESS',
  'VERIFYING',
  'COMPLETED',
  'FAILED',
  'CANCELLED',
] as const;
export type GoalStatus = (typeof GOAL_STATUSES)[number];

export function isGoalStatus(value: unknown): value is GoalStatus {
  return typeof value === 'string' && (GOAL_STATUSES as readonly string[]).includes(value);
}

export interface VerificationCriterion {
  readonly id: string;
  readonly text: string;
  readonly satisfied: boolean;
}

export interface GoalBudget {
  readonly maxCostUsd: number | null;
}

export interface Goal {
  readonly id: string;
  readonly organizationId: string;
  readonly projectId: string | null;
  readonly ownerId: string;
  readonly title: string;
  readonly desiredOutcome: string;
  readonly constraints: readonly string[];
  readonly deadline: Date | null;
  readonly budget: GoalBudget;
  readonly verificationCriteria: readonly VerificationCriterion[];
  readonly status: GoalStatus;
  readonly createdByUserId: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

const ALLOWED_GOAL_TRANSITIONS: Record<GoalStatus, readonly GoalStatus[]> = {
  DRAFT: ['PLANNING', 'CANCELLED'],
  PLANNING: ['PLANNED', 'DRAFT', 'CANCELLED'],
  PLANNED: ['APPROVED', 'PLANNING', 'CANCELLED'],
  APPROVED: ['IN_PROGRESS', 'PLANNING', 'CANCELLED'],
  IN_PROGRESS: ['VERIFYING', 'PLANNING', 'FAILED', 'CANCELLED'],
  VERIFYING: ['COMPLETED', 'IN_PROGRESS', 'FAILED'],
  COMPLETED: [],
  FAILED: ['PLANNING', 'CANCELLED'],
  CANCELLED: [],
};

export function allowedGoalTransitionsFrom(status: GoalStatus): readonly GoalStatus[] {
  return ALLOWED_GOAL_TRANSITIONS[status];
}

export interface CreateGoalInput {
  id: string;
  organizationId: string;
  projectId?: string | null;
  ownerId: string;
  title: string;
  desiredOutcome: string;
  constraints?: readonly string[];
  deadline?: Date | null;
  budget?: GoalBudget;
  verificationCriteria?: readonly Omit<VerificationCriterion, 'satisfied'>[];
  createdByUserId: string;
  now: Date;
}

export function createGoal({
  id,
  organizationId,
  projectId = null,
  ownerId,
  title,
  desiredOutcome,
  constraints = [],
  deadline = null,
  budget = { maxCostUsd: null },
  verificationCriteria = [],
  createdByUserId,
  now,
}: CreateGoalInput): Goal {
  return {
    id,
    organizationId,
    projectId,
    ownerId,
    title: assertNonEmptyString(title, 'Goal title', { min: 3, max: 200 }),
    desiredOutcome: assertNonEmptyString(desiredOutcome, 'Desired outcome', { min: 3, max: 2000 }),
    constraints,
    deadline,
    budget,
    verificationCriteria: verificationCriteria.map((criterion) => ({ ...criterion, satisfied: false })),
    status: 'DRAFT',
    createdByUserId,
    createdAt: now,
    updatedAt: now,
  };
}

export function transitionGoal(goal: Goal, status: GoalStatus, now: Date): Goal {
  if (goal.status === status) return goal;

  if (!ALLOWED_GOAL_TRANSITIONS[goal.status].includes(status)) {
    throw conflictError(`Cannot move goal ${goal.id} from ${goal.status} to ${status}`, {
      code: 'goal.invalid_transition',
      details: { goalId: goal.id, from: goal.status, to: status, allowed: ALLOWED_GOAL_TRANSITIONS[goal.status] },
    });
  }

  return { ...goal, status, updatedAt: now };
}

/**
 * Marks one criterion satisfied or not — a distinct, explicit decision
 * (mirroring `AcceptanceCriterion`), never inferred from task status.
 */
export function setGoalCriterionSatisfied(
  goal: Goal,
  criterionId: string,
  satisfied: boolean,
  now: Date,
): Goal {
  const criteria = goal.verificationCriteria.map((criterion) =>
    criterion.id === criterionId ? { ...criterion, satisfied } : criterion,
  );

  return { ...goal, verificationCriteria: criteria, updatedAt: now };
}

/**
 * A goal reaches `COMPLETED` only when every verification criterion is
 * satisfied — never because every task merely reports `DONE`. Zero
 * criteria is refused rather than trivially "passing": a goal with no way
 * to verify it is not a goal PulseOS can honestly call complete.
 */
export function closeGoal(goal: Goal, now: Date): Goal {
  if (goal.verificationCriteria.length === 0) {
    throw conflictError(`Goal ${goal.id} has no verification criteria to check`, {
      code: 'goal.no_verification_criteria',
      userMessage: 'Add at least one verification criterion before completing this goal.',
    });
  }

  const unsatisfied = goal.verificationCriteria.filter((criterion) => !criterion.satisfied);
  if (unsatisfied.length > 0) {
    throw conflictError(`Goal ${goal.id} has ${unsatisfied.length} unsatisfied verification criterion(s)`, {
      code: 'goal.criteria_unsatisfied',
      userMessage: 'Every verification criterion must be satisfied before this goal can be completed.',
      details: { unsatisfiedCriterionIds: unsatisfied.map((criterion) => criterion.id) },
    });
  }

  return transitionGoal(goal, 'COMPLETED', now);
}

// ---- Task plans ----

export const PLANNED_TASK_STATUSES = [
  'PENDING',
  'ASSIGNED',
  'IN_PROGRESS',
  'DONE',
  'FAILED',
  'BLOCKED',
] as const;
export type PlannedTaskStatus = (typeof PLANNED_TASK_STATUSES)[number];

export interface PlannedTask {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly order: number;
  /** Edges within this same plan — `TaskDependency`, embedded. */
  readonly dependsOnTaskIds: readonly string[];
  readonly requiredSkillNames: readonly string[];
  /** `AgentAssignment`, embedded — set by matching, one or neither, never both meaningfully at once. */
  readonly assignedAgentDefinitionId: string | null;
  readonly assignedUserId: string | null;
  /** Set once the plan is approved and a real `WorkItem` is created for this task. */
  readonly workItemId: string | null;
  readonly status: PlannedTaskStatus;
}

export const TASK_PLAN_STATUSES = ['PROPOSED', 'APPROVED', 'REJECTED', 'SUPERSEDED'] as const;
export type TaskPlanStatus = (typeof TASK_PLAN_STATUSES)[number];

export interface TaskPlan {
  readonly id: string;
  readonly organizationId: string;
  readonly goalId: string;
  readonly version: number;
  readonly status: TaskPlanStatus;
  readonly assumptions: readonly string[];
  readonly risks: readonly string[];
  readonly estimatedCostUsd: number | null;
  readonly tasks: readonly PlannedTask[];
  readonly plannerModelProvider: string;
  readonly plannerPromptVersion: string;
  readonly humanEdits: string | null;
  readonly createdByUserId: string;
  readonly decidedByUserId: string | null;
  readonly decidedAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface CreateTaskPlanInput {
  id: string;
  organizationId: string;
  goalId: string;
  version?: number;
  assumptions?: readonly string[];
  risks?: readonly string[];
  estimatedCostUsd?: number | null;
  tasks: readonly Omit<PlannedTask, 'status'>[];
  plannerModelProvider: string;
  plannerPromptVersion: string;
  createdByUserId: string;
  now: Date;
}

export function createTaskPlan({
  id,
  organizationId,
  goalId,
  version = 1,
  assumptions = [],
  risks = [],
  estimatedCostUsd = null,
  tasks,
  plannerModelProvider,
  plannerPromptVersion,
  createdByUserId,
  now,
}: CreateTaskPlanInput): TaskPlan {
  return {
    id,
    organizationId,
    goalId,
    version,
    status: 'PROPOSED',
    assumptions,
    risks,
    estimatedCostUsd,
    tasks: tasks.map((task) => ({
      ...task,
      status: task.assignedAgentDefinitionId !== null || task.assignedUserId !== null ? 'ASSIGNED' : 'PENDING',
    })),
    plannerModelProvider,
    plannerPromptVersion,
    humanEdits: null,
    createdByUserId,
    decidedByUserId: null,
    decidedAt: null,
    createdAt: now,
    updatedAt: now,
  };
}

/** Approves or rejects a `PROPOSED` plan — the human gate §75 requires before any real `WorkItem` is created from it. */
export function decideTaskPlan(
  plan: TaskPlan,
  decision: 'APPROVED' | 'REJECTED',
  decidedByUserId: string,
  now: Date,
  humanEdits: string | null = null,
): TaskPlan {
  if (plan.status !== 'PROPOSED') {
    throw conflictError(`Task plan ${plan.id} is not proposed (status: ${plan.status})`, {
      code: 'task_plan.not_proposed',
      details: { taskPlanId: plan.id, status: plan.status },
    });
  }

  return {
    ...plan,
    status: decision,
    humanEdits,
    decidedByUserId,
    decidedAt: now,
    updatedAt: now,
  };
}

/** Marks the previous plan superseded when a goal is re-planned — never mutated in place. */
export function supersedeTaskPlan(plan: TaskPlan, now: Date): TaskPlan {
  return { ...plan, status: 'SUPERSEDED', updatedAt: now };
}

/** Records that a task's `WorkItem` now exists — called once, right after plan approval creates it. */
export function linkPlannedTaskToWorkItem(plan: TaskPlan, taskId: string, workItemId: string, now: Date): TaskPlan {
  const tasks = plan.tasks.map((task) => (task.id === taskId ? { ...task, workItemId } : task));

  return { ...plan, tasks, updatedAt: now };
}
