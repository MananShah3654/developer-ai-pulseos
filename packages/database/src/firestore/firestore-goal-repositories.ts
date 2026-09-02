import type {
  Escalation,
  EscalationStatus,
  Goal,
  GoalStatus,
  TaskPlan,
  TenantContext,
} from '@pulseos/domain';
import type { Firestore } from 'firebase-admin/firestore';

import type {
  EscalationRepository,
  GoalRepositories,
  GoalRepository,
  TaskPlanRepository,
} from '../repositories/goal-ports';
import { GOAL_COLLECTIONS, getFirestoreDb } from './firestore-client';
import { escalationConverter, goalConverter, taskPlanConverter } from './goal-converters';
import { FirestoreTenantStore } from './firestore-work-repositories';

/** Firestore goal-planning repositories (§75). Same isolation guarantees as `firestore-agent-repositories.ts`. */

export class FirestoreGoalRepository extends FirestoreTenantStore<Goal> implements GoalRepository {
  constructor(db: Firestore) {
    super(db, GOAL_COLLECTIONS.goals, goalConverter, 'goal');
  }

  async listByOrganization(ctx: TenantContext, status?: GoalStatus): Promise<readonly Goal[]> {
    let query = this.scoped(ctx).orderBy('updatedAt', 'desc');
    if (status !== undefined) query = query.where('status', '==', status);

    return this.runQuery(query);
  }
}

export class FirestoreTaskPlanRepository
  extends FirestoreTenantStore<TaskPlan>
  implements TaskPlanRepository
{
  constructor(db: Firestore) {
    super(db, GOAL_COLLECTIONS.taskPlans, taskPlanConverter, 'taskPlan');
  }

  async listByGoal(ctx: TenantContext, goalId: string): Promise<readonly TaskPlan[]> {
    return this.runQuery(this.scoped(ctx).where('goalId', '==', goalId).orderBy('version', 'desc'));
  }
}

export class FirestoreEscalationRepository
  extends FirestoreTenantStore<Escalation>
  implements EscalationRepository
{
  constructor(db: Firestore) {
    super(db, GOAL_COLLECTIONS.escalations, escalationConverter, 'escalation');
  }

  async listByOrganization(
    ctx: TenantContext,
    status?: EscalationStatus,
  ): Promise<readonly Escalation[]> {
    let query = this.scoped(ctx).orderBy('createdAt', 'desc');
    if (status !== undefined) query = query.where('status', '==', status);

    return this.runQuery(query);
  }
}

export function createFirestoreGoalRepositories(db: Firestore = getFirestoreDb()): GoalRepositories {
  return {
    goals: new FirestoreGoalRepository(db),
    taskPlans: new FirestoreTaskPlanRepository(db),
    escalations: new FirestoreEscalationRepository(db),
  };
}
