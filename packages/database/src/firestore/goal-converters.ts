import type { Escalation, Goal, PlannedTask, TaskPlan, VerificationCriterion } from '@pulseos/domain';
import { Timestamp } from 'firebase-admin/firestore';

/** Domain <-> Firestore mapping for goal planning and delegation (§75). Same contract as `agent-converters.ts`. */

type Doc = Record<string, unknown>;

function toDate(value: unknown, field: string): Date {
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;

  throw new Error(`Expected a timestamp for ${field}, received ${typeof value}`);
}

function toOptionalDate(value: unknown, field: string): Date | null {
  return value === null || value === undefined ? null : toDate(value, field);
}

function toOptionalTimestamp(value: Date | null): Timestamp | null {
  return value === null ? null : Timestamp.fromDate(value);
}

function requireString(value: unknown, field: string): string {
  if (typeof value !== 'string') {
    throw new Error(`Expected a string for ${field}, received ${typeof value}`);
  }
  return value;
}

function optionalString(value: unknown): string | null {
  return value === null || value === undefined ? null : String(value);
}

function optionalNumber(value: unknown): number | null {
  return value === null || value === undefined ? null : Number(value);
}

function stringArray(value: unknown): readonly string[] {
  return Array.isArray(value) ? value.map((entry) => String(entry)) : [];
}

export const goalConverter = {
  toDoc(goal: Goal): Doc {
    return {
      organizationId: goal.organizationId,
      projectId: goal.projectId,
      ownerId: goal.ownerId,
      title: goal.title,
      desiredOutcome: goal.desiredOutcome,
      constraints: [...goal.constraints],
      deadline: toOptionalTimestamp(goal.deadline),
      budget: { ...goal.budget },
      verificationCriteria: goal.verificationCriteria.map((criterion) => ({ ...criterion })),
      status: goal.status,
      createdByUserId: goal.createdByUserId,
      createdAt: Timestamp.fromDate(goal.createdAt),
      updatedAt: Timestamp.fromDate(goal.updatedAt),
    };
  },

  fromDoc(id: string, doc: Doc): Goal {
    const budget = (doc['budget'] as Doc | undefined) ?? {};
    const criteria = Array.isArray(doc['verificationCriteria']) ? (doc['verificationCriteria'] as Doc[]) : [];

    return {
      id,
      organizationId: requireString(doc['organizationId'], 'goal.organizationId'),
      projectId: optionalString(doc['projectId']),
      ownerId: requireString(doc['ownerId'], 'goal.ownerId'),
      title: requireString(doc['title'], 'goal.title'),
      desiredOutcome: requireString(doc['desiredOutcome'], 'goal.desiredOutcome'),
      constraints: stringArray(doc['constraints']),
      deadline: toOptionalDate(doc['deadline'], 'goal.deadline'),
      budget: { maxCostUsd: optionalNumber(budget['maxCostUsd']) },
      verificationCriteria: criteria.map(
        (criterion) =>
          ({
            id: requireString(criterion['id'], 'goal.verificationCriteria.id'),
            text: requireString(criterion['text'], 'goal.verificationCriteria.text'),
            satisfied: Boolean(criterion['satisfied']),
          }) satisfies VerificationCriterion,
      ),
      status: requireString(doc['status'], 'goal.status') as Goal['status'],
      createdByUserId: requireString(doc['createdByUserId'], 'goal.createdByUserId'),
      createdAt: toDate(doc['createdAt'], 'goal.createdAt'),
      updatedAt: toDate(doc['updatedAt'], 'goal.updatedAt'),
    };
  },
};

function plannedTaskToDoc(task: PlannedTask): Doc {
  return {
    id: task.id,
    title: task.title,
    description: task.description,
    order: task.order,
    dependsOnTaskIds: [...task.dependsOnTaskIds],
    requiredSkillNames: [...task.requiredSkillNames],
    assignedAgentDefinitionId: task.assignedAgentDefinitionId,
    assignedUserId: task.assignedUserId,
    workItemId: task.workItemId,
    status: task.status,
  };
}

function plannedTaskFromDoc(doc: Doc): PlannedTask {
  return {
    id: requireString(doc['id'], 'taskPlan.tasks.id'),
    title: requireString(doc['title'], 'taskPlan.tasks.title'),
    description: requireString(doc['description'], 'taskPlan.tasks.description'),
    order: optionalNumber(doc['order']) ?? 0,
    dependsOnTaskIds: stringArray(doc['dependsOnTaskIds']),
    requiredSkillNames: stringArray(doc['requiredSkillNames']),
    assignedAgentDefinitionId: optionalString(doc['assignedAgentDefinitionId']),
    assignedUserId: optionalString(doc['assignedUserId']),
    workItemId: optionalString(doc['workItemId']),
    status: requireString(doc['status'], 'taskPlan.tasks.status') as PlannedTask['status'],
  };
}

export const taskPlanConverter = {
  toDoc(plan: TaskPlan): Doc {
    return {
      organizationId: plan.organizationId,
      goalId: plan.goalId,
      version: plan.version,
      status: plan.status,
      assumptions: [...plan.assumptions],
      risks: [...plan.risks],
      estimatedCostUsd: plan.estimatedCostUsd,
      tasks: plan.tasks.map(plannedTaskToDoc),
      plannerModelProvider: plan.plannerModelProvider,
      plannerPromptVersion: plan.plannerPromptVersion,
      humanEdits: plan.humanEdits,
      createdByUserId: plan.createdByUserId,
      decidedByUserId: plan.decidedByUserId,
      decidedAt: toOptionalTimestamp(plan.decidedAt),
      createdAt: Timestamp.fromDate(plan.createdAt),
      updatedAt: Timestamp.fromDate(plan.updatedAt),
    };
  },

  fromDoc(id: string, doc: Doc): TaskPlan {
    const tasks = Array.isArray(doc['tasks']) ? (doc['tasks'] as Doc[]) : [];

    return {
      id,
      organizationId: requireString(doc['organizationId'], 'taskPlan.organizationId'),
      goalId: requireString(doc['goalId'], 'taskPlan.goalId'),
      version: optionalNumber(doc['version']) ?? 1,
      status: requireString(doc['status'], 'taskPlan.status') as TaskPlan['status'],
      assumptions: stringArray(doc['assumptions']),
      risks: stringArray(doc['risks']),
      estimatedCostUsd: optionalNumber(doc['estimatedCostUsd']),
      tasks: tasks.map(plannedTaskFromDoc),
      plannerModelProvider: requireString(doc['plannerModelProvider'], 'taskPlan.plannerModelProvider'),
      plannerPromptVersion: requireString(doc['plannerPromptVersion'], 'taskPlan.plannerPromptVersion'),
      humanEdits: optionalString(doc['humanEdits']),
      createdByUserId: requireString(doc['createdByUserId'], 'taskPlan.createdByUserId'),
      decidedByUserId: optionalString(doc['decidedByUserId']),
      decidedAt: toOptionalDate(doc['decidedAt'], 'taskPlan.decidedAt'),
      createdAt: toDate(doc['createdAt'], 'taskPlan.createdAt'),
      updatedAt: toDate(doc['updatedAt'], 'taskPlan.updatedAt'),
    };
  },
};

export const escalationConverter = {
  toDoc(escalation: Escalation): Doc {
    return {
      organizationId: escalation.organizationId,
      goalId: escalation.goalId,
      plannedTaskId: escalation.plannedTaskId,
      reason: escalation.reason,
      status: escalation.status,
      createdAt: Timestamp.fromDate(escalation.createdAt),
      resolvedAt: toOptionalTimestamp(escalation.resolvedAt),
      resolvedByUserId: escalation.resolvedByUserId,
    };
  },

  fromDoc(id: string, doc: Doc): Escalation {
    return {
      id,
      organizationId: requireString(doc['organizationId'], 'escalation.organizationId'),
      goalId: requireString(doc['goalId'], 'escalation.goalId'),
      plannedTaskId: optionalString(doc['plannedTaskId']),
      reason: requireString(doc['reason'], 'escalation.reason'),
      status: requireString(doc['status'], 'escalation.status') as Escalation['status'],
      createdAt: toDate(doc['createdAt'], 'escalation.createdAt'),
      resolvedAt: toOptionalDate(doc['resolvedAt'], 'escalation.resolvedAt'),
      resolvedByUserId: optionalString(doc['resolvedByUserId']),
    };
  },
};
