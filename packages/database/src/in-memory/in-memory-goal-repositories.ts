import type {
  Escalation,
  EscalationStatus,
  Goal,
  GoalStatus,
  TaskPlan,
  TenantContext,
} from '@pulseos/domain';

import type {
  EscalationRepository,
  GoalRepositories,
  GoalRepository,
  TaskPlanRepository,
} from '../repositories/goal-ports';
import { InMemoryTenantStore } from './in-memory-work-repositories';

/** In-memory goal-planning repositories (§75). TEST AND LOCAL DEVELOPMENT ONLY. */

export class InMemoryGoalRepository extends InMemoryTenantStore<Goal> implements GoalRepository {
  constructor() {
    super('goal');
  }

  async listByOrganization(ctx: TenantContext, status?: GoalStatus): Promise<readonly Goal[]> {
    return this.all(ctx)
      .filter((goal) => status === undefined || goal.status === status)
      .sort((left, right) => right.updatedAt.getTime() - left.updatedAt.getTime());
  }
}

export class InMemoryTaskPlanRepository
  extends InMemoryTenantStore<TaskPlan>
  implements TaskPlanRepository
{
  constructor() {
    super('taskPlan');
  }

  async listByGoal(ctx: TenantContext, goalId: string): Promise<readonly TaskPlan[]> {
    return this.all(ctx)
      .filter((plan) => plan.goalId === goalId)
      .sort((left, right) => right.version - left.version);
  }
}

export class InMemoryEscalationRepository
  extends InMemoryTenantStore<Escalation>
  implements EscalationRepository
{
  constructor() {
    super('escalation');
  }

  async listByOrganization(
    ctx: TenantContext,
    status?: EscalationStatus,
  ): Promise<readonly Escalation[]> {
    return this.all(ctx)
      .filter((escalation) => status === undefined || escalation.status === status)
      .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime());
  }
}

export function createInMemoryGoalRepositories(): GoalRepositories {
  return {
    goals: new InMemoryGoalRepository(),
    taskPlans: new InMemoryTaskPlanRepository(),
    escalations: new InMemoryEscalationRepository(),
  };
}
