import type {
  Escalation,
  EscalationStatus,
  Goal,
  GoalStatus,
  TaskPlan,
  TenantContext,
} from '@pulseos/domain';

/** Repository interfaces for goal planning and delegation (§75, Milestone 14). */

export interface GoalRepository {
  create(ctx: TenantContext, goal: Goal): Promise<Goal>;
  findById(ctx: TenantContext, id: string): Promise<Goal | null>;
  update(ctx: TenantContext, goal: Goal): Promise<Goal>;
  listByOrganization(ctx: TenantContext, status?: GoalStatus): Promise<readonly Goal[]>;
}

export interface TaskPlanRepository {
  create(ctx: TenantContext, plan: TaskPlan): Promise<TaskPlan>;
  findById(ctx: TenantContext, id: string): Promise<TaskPlan | null>;
  update(ctx: TenantContext, plan: TaskPlan): Promise<TaskPlan>;
  /** Most recent version first. */
  listByGoal(ctx: TenantContext, goalId: string): Promise<readonly TaskPlan[]>;
}

export interface EscalationRepository {
  create(ctx: TenantContext, escalation: Escalation): Promise<Escalation>;
  findById(ctx: TenantContext, id: string): Promise<Escalation | null>;
  update(ctx: TenantContext, escalation: Escalation): Promise<Escalation>;
  listByOrganization(ctx: TenantContext, status?: EscalationStatus): Promise<readonly Escalation[]>;
}

export interface GoalRepositories {
  goals: GoalRepository;
  taskPlans: TaskPlanRepository;
  escalations: EscalationRepository;
}
