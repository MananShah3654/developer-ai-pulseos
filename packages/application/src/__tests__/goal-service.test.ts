import { beforeEach, describe, expect, it } from 'vitest';

import {
  InMemoryAgentJobRepository,
  createInMemoryGoalRepositories,
  createInMemoryWorkRepositories,
} from '@pulseos/database';
import type { Role, TenantContext } from '@pulseos/domain';
import { AppError } from '@pulseos/shared';

import { fixedClock, sequentialIdGenerator } from '../ports';
import { createProjectForContext } from '../services/work-service';
import {
  createGoalForContext,
  type GoalServiceDeps,
  getGoal,
  listGoals,
} from '../services/goal-service';

const NOW = new Date('2026-01-01T00:00:00.000Z');

function ctxFor(roles: Role[], organizationId = 'org_a', userId = 'user_a'): TenantContext {
  return { userId, organizationId, membershipId: `mem_${userId}`, roles };
}

describe('goal-service (Milestone 14)', () => {
  let deps: GoalServiceDeps;
  let managerCtx: TenantContext;

  beforeEach(() => {
    deps = {
      goals: createInMemoryGoalRepositories(),
      work: createInMemoryWorkRepositories(),
      agentJobs: new InMemoryAgentJobRepository(),
      clock: fixedClock(NOW),
      ids: sequentialIdGenerator(),
    };
    managerCtx = ctxFor(['MANAGER']);
  });

  it('refuses to create a goal without goal.manage', async () => {
    const developerCtx = ctxFor(['DEVELOPER']);

    await expect(
      createGoalForContext(deps, developerCtx, { title: 'Ship it', desiredOutcome: 'It ships' }),
    ).rejects.toThrowError(AppError);
  });

  it('CLIENT cannot even read goals', async () => {
    const goal = await createGoalForContext(deps, managerCtx, { title: 'Ship it', desiredOutcome: 'It ships' });
    const clientCtx = ctxFor(['CLIENT']);

    await expect(getGoal(deps, clientCtx, goal.id)).rejects.toThrowError(AppError);
  });

  it('is tenant-isolated — one organization cannot read another\'s goals', async () => {
    const orgACtx = ctxFor(['MANAGER'], 'org_a');
    const orgBCtx = ctxFor(['MANAGER'], 'org_b');

    const goal = await createGoalForContext(deps, orgACtx, { title: 'Org A goal', desiredOutcome: 'Outcome' });

    await expect(getGoal(deps, orgBCtx, goal.id)).rejects.toThrowError(AppError);
    expect(await listGoals(deps, orgBCtx)).toHaveLength(0);
    expect(await listGoals(deps, orgACtx)).toHaveLength(1);
  });

  it('creates a goal scoped to a real project', async () => {
    const project = await createProjectForContext(deps, managerCtx, { name: 'Payment Platform' });
    const goal = await createGoalForContext(deps, managerCtx, {
      title: 'Ship it',
      desiredOutcome: 'It ships',
      projectId: project.id,
    });

    expect(goal.projectId).toBe(project.id);
    expect(goal.status).toBe('DRAFT');
  });
});
