import { listWorkItems } from '@pulseos/application';
import type { GoalServiceDeps } from '@pulseos/application';
import { authorize } from '@pulseos/auth';
import type { AgentRepositories, AiRepositories } from '@pulseos/database';
import {
  type AgentRun,
  type AgentStepName,
  completeAgentRun,
  createAuditLogEntry,
  type DuplicateCandidate,
  type DuplicateCandidateSource,
  failAgentRun,
  findDuplicateCandidates,
  type Goal,
  type PlannedTask,
  recordAgentStep,
  startAgentRun,
  supersedeTaskPlan,
  createTaskPlan,
  type TaskPlan,
  type TenantContext,
  transitionGoal,
} from '@pulseos/domain';
import { AppError, conflictError } from '@pulseos/shared';

import { GOAL_PLAN_PROMPT_VERSION, GOAL_PLAN_SYSTEM_PROMPT } from '../prompts/goal-plan.v1';
import type { AIModelProvider } from '../providers/provider';
import { type GoalPlan, GoalPlanSchema, type GoalPlanTask } from '../schemas/goal-plan';

/**
 * AI COO goal planning (§75, Milestone 14) — the same propose-flow shape
 * as `qa-orchestrator.ts`: OBSERVE/UNDERSTAND the goal, build a
 * deterministic honest-floor draft, refine it through `generateStructured`,
 * match tasks to eligible employees, and persist a `TaskPlan` that stays
 * `PROPOSED` until a human decides it (`decideTaskPlanForContext`,
 * `@pulseos/application`). Nothing here creates a `WorkItem` — that only
 * happens once a human approves.
 */
export interface GoalOrchestratorDeps extends GoalServiceDeps {
  readonly ai: AiRepositories;
  readonly agents: AgentRepositories;
  readonly provider: AIModelProvider;
}

function truncate(text: string, max = 200): string {
  return text.length <= max ? text : `${text.slice(0, max)}…`;
}

function step(run: AgentRun, name: AgentStepName, summary: string, at: Date): AgentRun {
  return recordAgentStep(run, name, summary, at);
}

/** The honest floor: one task restating the goal, no invented dependencies or skills. */
function buildDeterministicDraft(goal: Goal): GoalPlan {
  return {
    tasks: [
      {
        title: goal.title,
        description: goal.desiredOutcome,
        dependsOnTaskIndices: [],
        requiredSkillNames: [],
      },
    ],
    assumptions: [],
    risks: [],
    estimatedCostUsd: null,
  };
}

function buildPrompt(goal: Goal, relatedWorkTitles: readonly string[], draft: GoalPlan): string {
  return [
    `Goal: ${goal.title}`,
    `Desired outcome: ${goal.desiredOutcome}`,
    goal.constraints.length === 0 ? '' : `Constraints:\n${goal.constraints.map((c) => `- ${c}`).join('\n')}`,
    goal.deadline === null ? '' : `Deadline: ${goal.deadline.toISOString()}`,
    relatedWorkTitles.length === 0
      ? 'No related work items found in this project.'
      : `Related existing work (for context, not to duplicate):\n${relatedWorkTitles.map((t) => `- ${t}`).join('\n')}`,
    '',
    "Deterministic draft (a starting point — refine it using the goal above, but don't invent content it doesn't support):",
    JSON.stringify(draft),
  ]
    .filter((line) => line.length > 0)
    .join('\n');
}

/** Resolves each task's `dependsOnTaskIndices` into real ids, dropping any forward/self/out-of-range reference rather than trusting AI-produced indices blindly. */
function resolveDependencies(index: number, dependsOnTaskIndices: readonly number[], taskIds: readonly string[]): readonly string[] {
  return dependsOnTaskIndices
    .filter((dependencyIndex) => dependencyIndex >= 0 && dependencyIndex < index)
    .map((dependencyIndex) => taskIds[dependencyIndex])
    .filter((id): id is string => id !== undefined);
}

export interface ProposeGoalPlanResult {
  readonly agentRun: AgentRun;
  readonly plan: TaskPlan;
  readonly duplicates: readonly DuplicateCandidate[];
}

export async function proposeGoalPlan(
  deps: GoalOrchestratorDeps,
  ctx: TenantContext,
  goalId: string,
): Promise<ProposeGoalPlanResult> {
  authorize(ctx, 'goal.manage');

  const goal = await deps.goals.goals.findById(ctx, goalId);
  if (goal === null) {
    throw conflictError(`Goal ${goalId} not found`, { code: 'goal.not_found' });
  }

  const now = deps.clock.now();
  const startedAtMs = Date.now();

  let run = startAgentRun({
    id: deps.ids.next('run'),
    organizationId: ctx.organizationId,
    userId: ctx.userId,
    agentName: 'goal-planner',
    modelProvider: deps.provider.name,
    promptVersion: GOAL_PLAN_PROMPT_VERSION,
    inputSummary: truncate(goal.title),
    now,
  });
  run = await deps.ai.agentRuns.create(ctx, run);

  try {
    run = step(run, 'OBSERVE', `Planning goal "${goal.title}".`, now);

    const relatedWork = goal.projectId === null ? [] : await listWorkItems(deps, ctx, { projectId: goal.projectId });
    run = step(run, 'UNDERSTAND', `${relatedWork.length} related work item(s) found.`, now);

    const draft = buildDeterministicDraft(goal);
    run = step(run, 'PLAN', 'Drafting a dependency-aware task plan.', now);
    run = step(run, 'AUTHORIZE', 'goal.manage authorized for this user.', now);
    run = step(run, 'POLICY_CHECK', 'Planning is AUTO_ALLOWED — no WorkItem is created until plan approval.', now);
    run = step(run, 'APPROVAL_IF_REQUIRED', 'No approval required to propose — only to act on it.', now);

    const generated = await deps.provider.generateStructured({
      system: GOAL_PLAN_SYSTEM_PROMPT,
      prompt: buildPrompt(goal, relatedWork.map((item) => item.title), draft),
      schema: GoalPlanSchema,
      schemaName: 'GoalPlan',
    });

    const taskIds = generated.tasks.map(() => deps.ids.next('task'));
    const skills = await deps.agents.skillDefinitions.listByOrganization(ctx);
    const skillIdByName = new Map(skills.map((skill) => [skill.name.toLowerCase(), skill.id]));
    const activeAgents = await deps.agents.agentDefinitions.listByOrganization(ctx, 'ACTIVE');

    const tasks: Omit<PlannedTask, 'status'>[] = generated.tasks.map((task: GoalPlanTask, index: number) => {
      const requiredSkillIds = task.requiredSkillNames
        .map((name) => skillIdByName.get(name.toLowerCase()))
        .filter((id): id is string => id !== undefined);

      const match =
        requiredSkillIds.length === 0
          ? undefined
          : activeAgents.find((agent) => requiredSkillIds.every((id) => agent.skillIds.includes(id)));

      return {
        id: taskIds[index]!,
        title: task.title,
        description: task.description,
        order: index,
        dependsOnTaskIds: resolveDependencies(index, task.dependsOnTaskIndices, taskIds),
        requiredSkillNames: task.requiredSkillNames,
        assignedAgentDefinitionId: match?.id ?? null,
        assignedUserId: null,
        workItemId: null,
      };
    });

    const unassignedCount = tasks.filter((task) => task.assignedAgentDefinitionId === null).length;
    run = step(
      run,
      'EXECUTE',
      `Matched ${tasks.length - unassignedCount}/${tasks.length} task(s) to an active employee; ${unassignedCount} left for a human.`,
      now,
    );

    const candidates: DuplicateCandidateSource[] = relatedWork.map((item) => ({
      source: 'INTERNAL_WORK_ITEM' as const,
      id: item.id,
      title: item.title,
    }));
    const duplicates = findDuplicateCandidates(goal.title, candidates);
    run = step(
      run,
      'VERIFY',
      duplicates.length > 0
        ? `Surfaced ${duplicates.length} possible duplicate(s) of existing work for the approver to review.`
        : 'No likely duplicates found.',
      now,
    );

    const existingPlans = await deps.goals.taskPlans.listByGoal(ctx, goal.id);
    const previousActive = existingPlans.find((plan) => plan.status === 'PROPOSED' || plan.status === 'APPROVED');
    if (previousActive !== undefined) {
      await deps.goals.taskPlans.update(ctx, supersedeTaskPlan(previousActive, now));
    }

    let plan = createTaskPlan({
      id: deps.ids.next('plan'),
      organizationId: ctx.organizationId,
      goalId: goal.id,
      version: existingPlans.length + 1,
      assumptions: generated.assumptions,
      risks: generated.risks,
      estimatedCostUsd: generated.estimatedCostUsd,
      tasks,
      plannerModelProvider: deps.provider.name,
      plannerPromptVersion: GOAL_PLAN_PROMPT_VERSION,
      createdByUserId: ctx.userId,
      now,
    });
    plan = await deps.goals.taskPlans.create(ctx, plan);

    const planningGoal = goal.status === 'PLANNING' ? goal : transitionGoal(goal, 'PLANNING', now);
    const plannedGoal = transitionGoal(planningGoal, 'PLANNED', now);
    await deps.goals.goals.update(ctx, plannedGoal);

    await deps.ai.auditLog.create(
      ctx,
      createAuditLogEntry({
        id: deps.ids.next('audit'),
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        agentRunId: run.id,
        agentName: run.agentName,
        actionType: 'goal.proposePlan',
        targetType: 'TaskPlan',
        targetId: plan.id,
        result: 'SUCCESS',
        detail: `Proposed plan v${plan.version} with ${tasks.length} task(s)`,
        correlationId: run.id,
        now,
      }),
    );
    run = step(run, 'AUDIT', 'Audit log entry written for this plan.', now);
    run = step(run, 'FOLLOW_UP', 'Waiting for a human to review and decide the plan.', now);

    run = completeAgentRun(run, {
      result: `Proposed plan v${plan.version} with ${tasks.length} task(s), ${unassignedCount} unassigned.`,
      now,
      latencyMs: Date.now() - startedAtMs,
    });
    run = await deps.ai.agentRuns.update(ctx, run);

    return { agentRun: run, plan, duplicates };
  } catch (error) {
    const failed = failAgentRun(run, AppError.from(error).message, deps.clock.now());
    await deps.ai.agentRuns.update(ctx, failed);
    throw error;
  }
}
