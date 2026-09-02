import type { AgentDefinition, SkillDefinition } from '@pulseos/domain';
import { Timestamp } from 'firebase-admin/firestore';

/** Domain <-> Firestore mapping for the AI workforce definition layer (§74). Same contract as `ai-converters.ts`. */

type Doc = Record<string, unknown>;

function toDate(value: unknown, field: string): Date {
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;

  throw new Error(`Expected a timestamp for ${field}, received ${typeof value}`);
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

export const agentDefinitionConverter = {
  toDoc(definition: AgentDefinition): Doc {
    return {
      organizationId: definition.organizationId,
      name: definition.name,
      roleTemplate: definition.roleTemplate,
      version: definition.version,
      status: definition.status,
      instructions: definition.instructions,
      skillIds: [...definition.skillIds],
      permissions: [...definition.permissions],
      knowledgeScope: { projectIds: [...definition.knowledgeScope.projectIds] },
      requiredConnectors: [...definition.requiredConnectors],
      budget: { ...definition.budget },
      managerId: definition.managerId,
      modelProvider: definition.modelProvider,
      createdByUserId: definition.createdByUserId,
      createdAt: Timestamp.fromDate(definition.createdAt),
      updatedAt: Timestamp.fromDate(definition.updatedAt),
    };
  },

  fromDoc(id: string, doc: Doc): AgentDefinition {
    const knowledgeScope = (doc['knowledgeScope'] as Doc | undefined) ?? {};
    const budget = (doc['budget'] as Doc | undefined) ?? {};

    return {
      id,
      organizationId: requireString(doc['organizationId'], 'agentDefinition.organizationId'),
      name: requireString(doc['name'], 'agentDefinition.name'),
      roleTemplate: optionalString(doc['roleTemplate']),
      version: optionalNumber(doc['version']) ?? 1,
      status: requireString(doc['status'], 'agentDefinition.status') as AgentDefinition['status'],
      instructions: requireString(doc['instructions'], 'agentDefinition.instructions'),
      skillIds: stringArray(doc['skillIds']),
      permissions: stringArray(doc['permissions']),
      knowledgeScope: { projectIds: stringArray(knowledgeScope['projectIds']) },
      requiredConnectors: stringArray(
        doc['requiredConnectors'],
      ) as AgentDefinition['requiredConnectors'],
      budget: {
        maxRequestsPerDay: optionalNumber(budget['maxRequestsPerDay']),
        maxCostUsdPerMonth: optionalNumber(budget['maxCostUsdPerMonth']),
      },
      managerId: optionalString(doc['managerId']),
      modelProvider: requireString(doc['modelProvider'], 'agentDefinition.modelProvider'),
      createdByUserId: requireString(doc['createdByUserId'], 'agentDefinition.createdByUserId'),
      createdAt: toDate(doc['createdAt'], 'agentDefinition.createdAt'),
      updatedAt: toDate(doc['updatedAt'], 'agentDefinition.updatedAt'),
    };
  },
};

export const skillDefinitionConverter = {
  toDoc(skill: SkillDefinition): Doc {
    return {
      organizationId: skill.organizationId,
      name: skill.name,
      version: skill.version,
      actionType: skill.actionType,
      description: skill.description,
      requiredConnectors: [...skill.requiredConnectors],
      riskCategory: skill.riskCategory,
      approvalPolicy: skill.approvalPolicy,
      costEstimate: skill.costEstimate,
      evaluationStatus: skill.evaluationStatus,
      createdAt: Timestamp.fromDate(skill.createdAt),
      updatedAt: Timestamp.fromDate(skill.updatedAt),
    };
  },

  fromDoc(id: string, doc: Doc): SkillDefinition {
    return {
      id,
      organizationId: requireString(doc['organizationId'], 'skillDefinition.organizationId'),
      name: requireString(doc['name'], 'skillDefinition.name'),
      version: optionalNumber(doc['version']) ?? 1,
      actionType: optionalString(doc['actionType']),
      description: requireString(doc['description'], 'skillDefinition.description'),
      requiredConnectors: stringArray(
        doc['requiredConnectors'],
      ) as SkillDefinition['requiredConnectors'],
      riskCategory: requireString(
        doc['riskCategory'],
        'skillDefinition.riskCategory',
      ) as SkillDefinition['riskCategory'],
      approvalPolicy: requireString(
        doc['approvalPolicy'],
        'skillDefinition.approvalPolicy',
      ) as SkillDefinition['approvalPolicy'],
      costEstimate: optionalString(doc['costEstimate']),
      evaluationStatus: requireString(
        doc['evaluationStatus'],
        'skillDefinition.evaluationStatus',
      ) as SkillDefinition['evaluationStatus'],
      createdAt: toDate(doc['createdAt'], 'skillDefinition.createdAt'),
      updatedAt: toDate(doc['updatedAt'], 'skillDefinition.updatedAt'),
    };
  },
};
