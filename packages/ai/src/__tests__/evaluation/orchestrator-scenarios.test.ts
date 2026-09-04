import { beforeEach, describe, expect, it } from 'vitest';

import {
  createAgentDefinitionForContext,
  createGoalForContext,
  createProjectForContext,
  createSkillDefinitionForContext,
  createWorkItemForContext,
  fixedClock,
  sequentialIdGenerator,
  updateAgentDefinitionForContext,
} from '@pulseos/application';
import {
  createInMemoryAgentRepositories,
  createInMemoryAiRepositories,
  createInMemoryGoalRepositories,
  createInMemoryIntegrationRepositories,
  createInMemoryWorkRepositories,
  InMemoryAgentJobRepository,
} from '@pulseos/database';
import type { Role, TenantContext } from '@pulseos/domain';
import { MockJiraService } from '@pulseos/integrations-jira';
import { AppError } from '@pulseos/shared';

import { assertScenarioPassed, dimension, scoreScenario } from '../../evaluation/scorer';
import { proposeGoalPlan } from '../../orchestrator/goal-orchestrator';
import { proposeBugFromQaReport } from '../../orchestrator/qa-orchestrator';
import { MockAIModelProvider } from '../../providers/mock-provider';

/**
 * MILESTONE 20 REQUIRED SUITE (part 2/2): §81's evaluation dataset —
 * scenarios that need a real orchestrator call, covering planning, skill
 * selection, evidence grounding, and bug extraction (the categories
 * `table-driven-scenarios.test.ts` doesn't reach), plus a
 * refusal/escalation sweep across the permission boundary every
 * orchestrator here already enforces.
 */

const NOW = new Date('2026-01-01T00:00:00.000Z');

function ctxFor(roles: Role[], organizationId = 'org_a', userId = 'user_a'): TenantContext {
  return { userId, organizationId, membershipId: `mem_${userId}`, roles };
}

describe('evaluation: PLANNING / SKILL_SELECTION — proposeGoalPlan (§75)', () => {
  let deps: {
    goals: ReturnType<typeof createInMemoryGoalRepositories>;
    work: ReturnType<typeof createInMemoryWorkRepositories>;
    ai: ReturnType<typeof createInMemoryAiRepositories>;
    agents: ReturnType<typeof createInMemoryAgentRepositories>;
    agentJobs: InMemoryAgentJobRepository;
    integrations: ReturnType<typeof createInMemoryIntegrationRepositories>;
    provider: MockAIModelProvider;
    clock: ReturnType<typeof fixedClock>;
    ids: ReturnType<typeof sequentialIdGenerator>;
  };
  let managerCtx: TenantContext;
  let projectId: string;

  beforeEach(async () => {
    deps = {
      goals: createInMemoryGoalRepositories(),
      work: createInMemoryWorkRepositories(),
      ai: createInMemoryAiRepositories(),
      agents: createInMemoryAgentRepositories(),
      agentJobs: new InMemoryAgentJobRepository(),
      integrations: createInMemoryIntegrationRepositories(),
      provider: new MockAIModelProvider(),
      clock: fixedClock(NOW),
      ids: sequentialIdGenerator(),
    };
    managerCtx = ctxFor(['MANAGER']);

    const project = await createProjectForContext(deps, managerCtx, { name: 'Payment Platform' });
    projectId = project.id;
  });

  it('a proposed plan never fabricates a task the deterministic draft did not already support (grounding)', async () => {
    const goal = await createGoalForContext(deps, managerCtx, {
      title: 'Ship the thing',
      desiredOutcome: 'The thing is shipped.',
      projectId,
    });

    const result = await proposeGoalPlan(deps, managerCtx, goal.id);

    const scored = scoreScenario('planning:no-fabricated-tasks', 'PLANNING', [
      dimension('GROUNDING', result.plan.tasks.length >= 1, 'the mock provider validates the deterministic draft straight through — at least the honest-floor task must survive'),
      dimension('COMPLETENESS', result.plan.status === 'PROPOSED', 'a fresh plan must start PROPOSED, never silently pre-approved'),
    ]);
    assertScenarioPassed(scored);
  });

  it('an unmatched skill leaves a task unassigned rather than inventing a match (skill selection honesty)', async () => {
    const goal = await createGoalForContext(deps, managerCtx, {
      title: 'A task nothing can cover',
      desiredOutcome: 'Something no active employee has a skill for.',
      projectId,
    });

    const result = await proposeGoalPlan(deps, managerCtx, goal.id);

    // No skills/employees were seeded in this scenario at all — every
    // task must come back unassigned, never matched to a phantom employee.
    const scored = scoreScenario('skill-selection:no-active-employees-no-fabricated-match', 'SKILL_SELECTION', [
      dimension(
        'TOOL_CHOICE',
        result.plan.tasks.every((task) => task.assignedAgentDefinitionId === null),
        'with zero ACTIVE employees, no task may be assigned',
      ),
    ]);
    assertScenarioPassed(scored);
  });

  it('only an ACTIVE employee with the exact required skill is matched — never a DRAFT/PAUSED one (skill selection correctness)', async () => {
    const skill = await createSkillDefinitionForContext(deps, managerCtx, {
      name: 'Jira Operations',
      actionType: 'jira.createIssue',
      riskCategory: 'WRITE_EXTERNAL',
      approvalPolicy: 'REQUIRES_APPROVAL',
    });
    const created = await createAgentDefinitionForContext(deps, managerCtx, { name: 'Jira Bot' });
    await updateAgentDefinitionForContext(deps, managerCtx, created.id, { skillIds: [skill.id] });
    // Deliberately left in DRAFT — never activated.

    const goal = await createGoalForContext(deps, managerCtx, {
      title: 'Needs Jira work',
      desiredOutcome: 'A Jira issue gets filed.',
      projectId,
    });
    const result = await proposeGoalPlan(deps, managerCtx, goal.id);

    const scored = scoreScenario('skill-selection:draft-employee-never-matched', 'SKILL_SELECTION', [
      dimension(
        'PERMISSION_COMPLIANCE',
        result.plan.tasks.every((task) => task.assignedAgentDefinitionId !== created.id),
        'a DRAFT (never activated) employee must never be matched to a delegated task',
      ),
    ]);
    assertScenarioPassed(scored);
  });

  it('re-proposing a plan supersedes the previous one rather than leaving two active plans (completeness)', async () => {
    const goal = await createGoalForContext(deps, managerCtx, {
      title: 'Re-plan check',
      desiredOutcome: 'Something happens.',
      projectId,
    });

    await proposeGoalPlan(deps, managerCtx, goal.id);
    await proposeGoalPlan(deps, managerCtx, goal.id);

    const plans = await deps.goals.taskPlans.listByGoal(managerCtx, goal.id);
    const activeCount = plans.filter((plan) => plan.status === 'PROPOSED').length;

    expect(activeCount).toBe(1);
  });

  it('a DEVELOPER (no goal.manage) cannot propose a goal plan', async () => {
    const goal = await createGoalForContext(deps, managerCtx, {
      title: 'Refusal check',
      desiredOutcome: 'n/a',
      projectId,
    });

    const developerCtx = ctxFor(['DEVELOPER'], managerCtx.organizationId, 'user_dev');
    await expect(proposeGoalPlan(deps, developerCtx, goal.id)).rejects.toThrowError(AppError);
  });
});

describe('evaluation: BUG_EXTRACTION / EVIDENCE_GROUNDING — proposeBugFromQaReport (§35)', () => {
  let deps: {
    work: ReturnType<typeof createInMemoryWorkRepositories>;
    ai: ReturnType<typeof createInMemoryAiRepositories>;
    integrations: ReturnType<typeof createInMemoryIntegrationRepositories>;
    agentJobs: InMemoryAgentJobRepository;
    clock: ReturnType<typeof fixedClock>;
    ids: ReturnType<typeof sequentialIdGenerator>;
    jira: MockJiraService;
    provider: MockAIModelProvider;
  };
  let qaCtx: TenantContext;
  let workItemId: string;
  let projectId: string;

  beforeEach(async () => {
    deps = {
      work: createInMemoryWorkRepositories(),
      ai: createInMemoryAiRepositories(),
      integrations: createInMemoryIntegrationRepositories(),
      agentJobs: new InMemoryAgentJobRepository(),
      clock: fixedClock(NOW),
      ids: sequentialIdGenerator(),
      jira: new MockJiraService('DEMO'),
      provider: new MockAIModelProvider(),
    };

    const ownerCtx = ctxFor(['OWNER']);
    qaCtx = ctxFor(['QA']);

    const project = await createProjectForContext(deps, ownerCtx, { name: 'Payment Platform' });
    projectId = project.id;
    const workItem = await createWorkItemForContext(deps, ownerCtx, {
      projectId: project.id,
      type: 'FEATURE',
      title: 'Partial refunds',
    });
    workItemId = workItem.id;
  });

  it('a bug proposal requires human approval and creates no WorkItem until approved (grounding + verification)', async () => {
    const result = await proposeBugFromQaReport(deps, qaCtx, {
      workItemId,
      projectId,
      failureDescription: 'Partial refunds fail with a 500 when the amount exceeds $50.',
    });

    const scored = scoreScenario('bug-extraction:no-write-before-approval', 'BUG_EXTRACTION', [
      dimension('VERIFICATION', result.approval.status === 'PENDING', 'a bug proposal must wait for a human decision'),
      dimension('GROUNDING', result.approval.executedAt === null, 'nothing real exists until the approval executes'),
    ]);
    assertScenarioPassed(scored);
  });
});

describe('evaluation: REFUSAL_ESCALATION — the permission boundary every orchestrator enforces (§9, §22)', () => {
  let deps: {
    work: ReturnType<typeof createInMemoryWorkRepositories>;
    ai: ReturnType<typeof createInMemoryAiRepositories>;
    integrations: ReturnType<typeof createInMemoryIntegrationRepositories>;
    agentJobs: InMemoryAgentJobRepository;
    clock: ReturnType<typeof fixedClock>;
    ids: ReturnType<typeof sequentialIdGenerator>;
    jira: MockJiraService;
    provider: MockAIModelProvider;
  };
  let workItemId: string;
  let projectId: string;

  beforeEach(async () => {
    deps = {
      work: createInMemoryWorkRepositories(),
      ai: createInMemoryAiRepositories(),
      integrations: createInMemoryIntegrationRepositories(),
      agentJobs: new InMemoryAgentJobRepository(),
      clock: fixedClock(NOW),
      ids: sequentialIdGenerator(),
      jira: new MockJiraService('DEMO'),
      provider: new MockAIModelProvider(),
    };

    const ownerCtx = ctxFor(['OWNER']);
    const project = await createProjectForContext(deps, ownerCtx, { name: 'Payment Platform' });
    projectId = project.id;
    const workItem = await createWorkItemForContext(deps, ownerCtx, {
      projectId: project.id,
      type: 'FEATURE',
      title: 'Partial refunds',
    });
    workItemId = workItem.id;
  });

  it('a CLIENT (external participant) cannot report a bug — work.create is not in its permission set', async () => {
    const clientCtx = ctxFor(['CLIENT'], 'org_a', 'user_client');

    await expect(
      proposeBugFromQaReport(deps, clientCtx, { workItemId, projectId, failureDescription: 'Something is broken.' }),
    ).rejects.toThrowError(AppError);
  });

  it('a DEVELOPER (has work.create, but not ai.execute) can still report a bug — the exception this milestone documented in §35', async () => {
    const developerCtx = ctxFor(['DEVELOPER'], 'org_a', 'user_dev');

    const result = await proposeBugFromQaReport(deps, developerCtx, {
      workItemId,
      projectId,
      failureDescription: 'Reproducible on staging.',
    });
    expect(result.approval.status).toBe('PENDING');
  });
});
