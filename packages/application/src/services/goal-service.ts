import { authorize } from '@pulseos/auth';
import type { AgentJobRepository, GoalRepositories, WorkRepositories } from '@pulseos/database';
import {
  closeGoal as closeGoalDomain,
  createEscalation,
  createGoal,
  createWorkItem,
  type Escalation,
  type EscalationStatus,
  type Goal,
  type GoalBudget,
  type GoalStatus,
  type PlannedTask,
  linkPlannedTaskToWorkItem,
  resolveEscalation,
  setGoalCriterionSatisfied,
  type TaskPlan,
  type TenantContext,
  decideTaskPlan as decideTaskPlanDomain,
  transitionGoal,
} from '@pulseos/domain';
import { addExternalLink, type VerificationCriterion } from '@pulseos/domain';
import { conflictError, notFoundError } from '@pulseos/shared';

import type { Clock, IdGenerator } from '../ports';
import { enqueueAgentJobForContext } from './agent-job-service';

/**
 * Goal planning and delegation (§75, Milestone 14) — the non-AI half:
 * creating goals, deciding a proposed plan (which is what actually creates
 * real internal `WorkItem`s, per §75's "two distinct approval gates"),
 * verification, and escalations. Planning itself (`proposeGoalPlan`, which
 * calls an `AIModelProvider`) lives in `@pulseos/ai`, which depends on this
 * package — not the other way around.
 */
export interface GoalServiceDeps {
  readonly goals: GoalRepositories;
  readonly work: WorkRepositories;
  readonly agentJobs: AgentJobRepository;
  readonly clock: Clock;
  readonly ids: IdGenerator;
}

export interface CreateGoalServiceInput {
  readonly projectId?: string | null;
  readonly ownerId?: string;
  readonly title: string;
  readonly desiredOutcome: string;
  readonly constraints?: readonly string[];
  readonly deadline?: Date | null;
  readonly budget?: GoalBudget;
  readonly verificationCriteria?: readonly Omit<VerificationCriterion, 'satisfied'>[];
}

export async function createGoalForContext(
  deps: GoalServiceDeps,
  ctx: TenantContext,
  input: CreateGoalServiceInput,
): Promise<Goal> {
  authorize(ctx, 'goal.manage');

  const goal = createGoal({
    id: deps.ids.next('goal'),
    organizationId: ctx.organizationId,
    projectId: input.projectId,
    ownerId: input.ownerId ?? ctx.userId,
    title: input.title,
    desiredOutcome: input.desiredOutcome,
    constraints: input.constraints,
    deadline: input.deadline,
    budget: input.budget,
    verificationCriteria: input.verificationCriteria,
    createdByUserId: ctx.userId,
    now: deps.clock.now(),
  });

  return deps.goals.goals.create(ctx, goal);
}

export async function listGoals(
  deps: GoalServiceDeps,
  ctx: TenantContext,
  status?: GoalStatus,
): Promise<readonly Goal[]> {
  authorize(ctx, 'goal.read');

  return deps.goals.goals.listByOrganization(ctx, status);
}

export async function getGoal(deps: GoalServiceDeps, ctx: TenantContext, id: string): Promise<Goal> {
  authorize(ctx, 'goal.read');

  const goal = await deps.goals.goals.findById(ctx, id);
  if (goal === null) {
    throw notFoundError(`Goal ${id} not found`, { code: 'goal.not_found' });
  }

  return goal;
}

export async function listTaskPlans(
  deps: GoalServiceDeps,
  ctx: TenantContext,
  goalId: string,
): Promise<readonly TaskPlan[]> {
  authorize(ctx, 'goal.read');

  return deps.goals.taskPlans.listByGoal(ctx, goalId);
}

export async function getTaskPlan(deps: GoalServiceDeps, ctx: TenantContext, id: string): Promise<TaskPlan> {
  authorize(ctx, 'goal.read');

  const plan = await deps.goals.taskPlans.findById(ctx, id);
  if (plan === null) {
    throw notFoundError(`Task plan ${id} not found`, { code: 'task_plan.not_found' });
  }

  return plan;
}

/**
 * The plan-level human approval gate (§75). Approving is what authorizes
 * creating one real internal `WorkItem` per `PlannedTask` — the human
 * already reviewed each task by name in the plan, so this *is* the
 * approval §22 requires for creating internal work. It never
 * pre-authorizes any external write; those still go through the existing
 * `Approval`/`classifyAction` machinery whenever Milestone 15/16 executes
 * them.
 */
export async function decideTaskPlanForContext(
  deps: GoalServiceDeps,
  ctx: TenantContext,
  planId: string,
  decision: 'APPROVED' | 'REJECTED',
  humanEdits: string | null = null,
): Promise<TaskPlan> {
  authorize(ctx, 'goal.manage');

  const plan = await getTaskPlan(deps, ctx, planId);
  const now = deps.clock.now();

  // Approving a plan creates real WorkItems — hold the same permission a
  // direct `work.create` call would require, not just `goal.manage`.
  // Every role with `goal.manage` also has `work.create` today, but this
  // makes the requirement explicit rather than an accident of the matrix.
  if (decision === 'APPROVED') authorize(ctx, 'work.create');

  let decided = decideTaskPlanDomain(plan, decision, ctx.userId, now, humanEdits);
  decided = await deps.goals.taskPlans.update(ctx, decided);

  if (decision === 'REJECTED') return decided;

  const goal = await getGoal(deps, ctx, plan.goalId);
  if (goal.projectId === null) {
    throw conflictError(`Goal ${goal.id} has no project — cannot create work items`, {
      code: 'goal.project_missing',
      userMessage: 'Assign this goal to a project before approving its plan.',
    });
  }

  for (const task of decided.tasks) {
    const workItem = createWorkItem({
      id: deps.ids.next('work'),
      organizationId: ctx.organizationId,
      projectId: goal.projectId,
      type: 'TASK',
      title: task.title,
      description: task.description,
      assigneeId: task.assignedUserId,
      source: 'AI',
      now,
    });

    const linked = addExternalLink(workItem, { type: 'GOAL', externalId: goal.id, url: null }, now);
    await deps.work.workItems.create(ctx, linked);

    decided = linkPlannedTaskToWorkItem(decided, task.id, linked.id, now);

    // Milestone 14's own leftover, per §75/§76: an approved task assigned
    // to an AI employee has never actually run. Enqueueing it here — once,
    // idempotency-keyed to this exact task — is the connective tissue
    // between plan approval and Milestone 15's durable runtime actually
    // executing it. A task with no AI assignment is left for a human, the
    // same as any other unassigned WorkItem.
    if (task.assignedAgentDefinitionId !== null) {
      await enqueueAgentJobForContext(deps, ctx, {
        jobType: 'plannedTask.execute',
        payload: {
          taskPlanId: decided.id,
          plannedTaskId: task.id,
          agentDefinitionId: task.assignedAgentDefinitionId,
        },
        idempotencyKey: `plannedTask:${task.id}`,
        correlationId: goal.id,
      });
    }
  }

  decided = await deps.goals.taskPlans.update(ctx, decided);

  let updatedGoal = transitionGoal(goal, 'APPROVED', now);
  updatedGoal = transitionGoal(updatedGoal, 'IN_PROGRESS', now);
  await deps.goals.goals.update(ctx, updatedGoal);

  return decided;
}

export async function setGoalCriterionSatisfiedForContext(
  deps: GoalServiceDeps,
  ctx: TenantContext,
  goalId: string,
  criterionId: string,
  satisfied: boolean,
): Promise<Goal> {
  authorize(ctx, 'goal.manage');

  const goal = await getGoal(deps, ctx, goalId);
  const updated = setGoalCriterionSatisfied(goal, criterionId, satisfied, deps.clock.now());

  return deps.goals.goals.update(ctx, updated);
}

/** Closes a goal — refuses unless every verification criterion is satisfied (§75: never just because tasks report done). */
export async function closeGoalForContext(
  deps: GoalServiceDeps,
  ctx: TenantContext,
  goalId: string,
): Promise<Goal> {
  authorize(ctx, 'goal.manage');

  const goal = await getGoal(deps, ctx, goalId);
  const now = deps.clock.now();

  const verifying = goal.status === 'IN_PROGRESS' ? transitionGoal(goal, 'VERIFYING', now) : goal;
  const closed = closeGoalDomain(verifying, now);

  return deps.goals.goals.update(ctx, closed);
}

export async function listEscalations(
  deps: GoalServiceDeps,
  ctx: TenantContext,
  status?: EscalationStatus,
): Promise<readonly Escalation[]> {
  authorize(ctx, 'goal.read');

  return deps.goals.escalations.listByOrganization(ctx, status);
}

export async function resolveEscalationForContext(
  deps: GoalServiceDeps,
  ctx: TenantContext,
  escalationId: string,
): Promise<Escalation> {
  authorize(ctx, 'goal.manage');

  const escalation = await deps.goals.escalations.findById(ctx, escalationId);
  if (escalation === null) {
    throw notFoundError(`Escalation ${escalationId} not found`, { code: 'escalation.not_found' });
  }

  const resolved = resolveEscalation(escalation, ctx.userId, deps.clock.now());
  return deps.goals.escalations.update(ctx, resolved);
}

/** Raises an escalation — called by the planner (no eligible employee, budget insufficient) as well as available for direct use. Not permission-gated beyond the caller already being authorized to touch this goal, since it is a side effect of an already-authorized action, not a new entry point. */
export async function raiseEscalation(
  deps: GoalServiceDeps,
  ctx: TenantContext,
  goalId: string,
  reason: string,
  plannedTaskId: string | null = null,
): Promise<Escalation> {
  const escalation = createEscalation({
    id: deps.ids.next('esc'),
    organizationId: ctx.organizationId,
    goalId,
    plannedTaskId,
    reason,
    now: deps.clock.now(),
  });

  return deps.goals.escalations.create(ctx, escalation);
}

export type { PlannedTask };
