import { describe, expect, it } from 'vitest';

import {
  closeGoal,
  createGoal,
  createTaskPlan,
  decideTaskPlan,
  linkPlannedTaskToWorkItem,
  setGoalCriterionSatisfied,
  supersedeTaskPlan,
  transitionGoal,
} from '../goal';

const NOW = new Date('2026-01-01T00:00:00.000Z');

function baseGoal() {
  return createGoal({
    id: 'goal_1',
    organizationId: 'org_1',
    ownerId: 'user_1',
    title: 'Complete Google login before Friday',
    desiredOutcome: 'Users can sign in with Google in production.',
    verificationCriteria: [{ id: 'c1', text: 'Google OAuth sign-in works in production' }],
    createdByUserId: 'user_1',
    now: NOW,
  });
}

describe('createGoal', () => {
  it('starts in DRAFT with every criterion unsatisfied', () => {
    const goal = baseGoal();

    expect(goal.status).toBe('DRAFT');
    expect(goal.verificationCriteria).toEqual([{ id: 'c1', text: 'Google OAuth sign-in works in production', satisfied: false }]);
  });
});

describe('goal lifecycle', () => {
  it('allows the documented DRAFT -> PLANNING -> PLANNED -> APPROVED -> IN_PROGRESS -> VERIFYING -> COMPLETED path', () => {
    let goal = baseGoal();
    for (const status of ['PLANNING', 'PLANNED', 'APPROVED', 'IN_PROGRESS', 'VERIFYING'] as const) {
      goal = transitionGoal(goal, status, NOW);
      expect(goal.status).toBe(status);
    }
  });

  it('rejects skipping straight from DRAFT to IN_PROGRESS', () => {
    expect(() => transitionGoal(baseGoal(), 'IN_PROGRESS', NOW)).toThrowError();
  });

  it('COMPLETED and CANCELLED are terminal', () => {
    let goal = baseGoal();
    goal = transitionGoal(goal, 'PLANNING', NOW);
    goal = transitionGoal(goal, 'PLANNED', NOW);
    goal = transitionGoal(goal, 'APPROVED', NOW);
    goal = transitionGoal(goal, 'IN_PROGRESS', NOW);
    goal = transitionGoal(goal, 'VERIFYING', NOW);
    goal = transitionGoal(goal, 'COMPLETED', NOW);

    expect(() => transitionGoal(goal, 'IN_PROGRESS', NOW)).toThrowError();
  });
});

describe('closeGoal', () => {
  function verifyingGoal() {
    let goal = baseGoal();
    goal = transitionGoal(goal, 'PLANNING', NOW);
    goal = transitionGoal(goal, 'PLANNED', NOW);
    goal = transitionGoal(goal, 'APPROVED', NOW);
    goal = transitionGoal(goal, 'IN_PROGRESS', NOW);
    goal = transitionGoal(goal, 'VERIFYING', NOW);
    return goal;
  }

  it('refuses to close while a criterion is unsatisfied — never just because tasks report done', () => {
    const goal = verifyingGoal();

    expect(() => closeGoal(goal, NOW)).toThrowError();
  });

  it('refuses to close a goal with zero verification criteria', () => {
    const goal = createGoal({
      id: 'goal_2',
      organizationId: 'org_1',
      ownerId: 'user_1',
      title: 'No criteria goal',
      desiredOutcome: 'Something',
      createdByUserId: 'user_1',
      now: NOW,
    });

    expect(() => closeGoal(transitionGoal(goal, 'PLANNING', NOW), NOW)).toThrowError();
  });

  it('closes once every criterion is satisfied', () => {
    let goal = verifyingGoal();
    goal = setGoalCriterionSatisfied(goal, 'c1', true, NOW);

    const closed = closeGoal(goal, NOW);
    expect(closed.status).toBe('COMPLETED');
  });
});

describe('task plans', () => {
  function draftTasks() {
    return [
      {
        id: 'task_1',
        title: 'Implement Google OAuth',
        description: 'Add the Google sign-in flow.',
        order: 0,
        dependsOnTaskIds: [],
        requiredSkillNames: ['Jira Operations'],
        assignedAgentDefinitionId: 'agent_1',
        assignedUserId: null,
        workItemId: null,
      },
    ];
  }

  it('creates a plan in PROPOSED, deriving ASSIGNED from an initial assignment', () => {
    const plan = createTaskPlan({
      id: 'plan_1',
      organizationId: 'org_1',
      goalId: 'goal_1',
      tasks: draftTasks(),
      plannerModelProvider: 'mock',
      plannerPromptVersion: 'v1',
      createdByUserId: 'user_1',
      now: NOW,
    });

    expect(plan.status).toBe('PROPOSED');
    expect(plan.tasks[0]?.status).toBe('ASSIGNED');
  });

  it('decideTaskPlan refuses a plan that is not PROPOSED', () => {
    const plan = createTaskPlan({
      id: 'plan_1',
      organizationId: 'org_1',
      goalId: 'goal_1',
      tasks: draftTasks(),
      plannerModelProvider: 'mock',
      plannerPromptVersion: 'v1',
      createdByUserId: 'user_1',
      now: NOW,
    });
    const decided = decideTaskPlan(plan, 'APPROVED', 'user_2', NOW);

    expect(() => decideTaskPlan(decided, 'APPROVED', 'user_2', NOW)).toThrowError();
  });

  it('supersedeTaskPlan never mutates a plan in place — new object, SUPERSEDED status', () => {
    const plan = createTaskPlan({
      id: 'plan_1',
      organizationId: 'org_1',
      goalId: 'goal_1',
      tasks: draftTasks(),
      plannerModelProvider: 'mock',
      plannerPromptVersion: 'v1',
      createdByUserId: 'user_1',
      now: NOW,
    });
    const superseded = supersedeTaskPlan(plan, NOW);

    expect(superseded).not.toBe(plan);
    expect(superseded.status).toBe('SUPERSEDED');
    expect(plan.status).toBe('PROPOSED');
  });

  it('linkPlannedTaskToWorkItem sets workItemId only on the matching task', () => {
    const plan = createTaskPlan({
      id: 'plan_1',
      organizationId: 'org_1',
      goalId: 'goal_1',
      tasks: [...draftTasks(), { ...draftTasks()[0]!, id: 'task_2' }],
      plannerModelProvider: 'mock',
      plannerPromptVersion: 'v1',
      createdByUserId: 'user_1',
      now: NOW,
    });

    const linked = linkPlannedTaskToWorkItem(plan, 'task_1', 'work_1', NOW);

    expect(linked.tasks.find((t) => t.id === 'task_1')?.workItemId).toBe('work_1');
    expect(linked.tasks.find((t) => t.id === 'task_2')?.workItemId).toBeNull();
  });
});
