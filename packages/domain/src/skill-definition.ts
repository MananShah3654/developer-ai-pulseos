import type { IntegrationProvider } from './integration';
import { assertNonEmptyString } from './validation';

/**
 * `SkillDefinition` (§74, Milestone 13) — a reference to a capability this
 * system already knows how to execute safely, not an arbitrary new one a
 * definition can invent. When it maps to an `actionType`, its
 * `approvalPolicy` must never be looser than `@pulseos/ai`'s
 * `classifyAction(actionType)` already requires — checked at the
 * application layer, since `@pulseos/domain` cannot depend on
 * `@pulseos/ai`.
 */

export const SKILL_RISK_CATEGORIES = ['READ_ONLY', 'WRITE_INTERNAL', 'WRITE_EXTERNAL'] as const;
export type SkillRiskCategory = (typeof SKILL_RISK_CATEGORIES)[number];

export function isSkillRiskCategory(value: unknown): value is SkillRiskCategory {
  return typeof value === 'string' && (SKILL_RISK_CATEGORIES as readonly string[]).includes(value);
}

export const SKILL_APPROVAL_POLICIES = ['AUTO_ALLOWED', 'REQUIRES_APPROVAL', 'FORBIDDEN'] as const;
export type SkillApprovalPolicy = (typeof SKILL_APPROVAL_POLICIES)[number];

export function isSkillApprovalPolicy(value: unknown): value is SkillApprovalPolicy {
  return typeof value === 'string' && (SKILL_APPROVAL_POLICIES as readonly string[]).includes(value);
}

export const SKILL_EVALUATION_STATUSES = ['UNEVALUATED', 'PASSING', 'FAILING'] as const;
export type SkillEvaluationStatus = (typeof SKILL_EVALUATION_STATUSES)[number];

export interface SkillDefinition {
  readonly id: string;
  readonly organizationId: string;
  readonly name: string;
  readonly version: number;
  /** A reference into `@pulseos/ai`'s fixed `ActionType` vocabulary (§22) — a plain string here, cross-checked at the application layer. Null for a read-only/informational skill with no policy-gated action. */
  readonly actionType: string | null;
  readonly description: string;
  readonly requiredConnectors: readonly IntegrationProvider[];
  readonly riskCategory: SkillRiskCategory;
  readonly approvalPolicy: SkillApprovalPolicy;
  readonly costEstimate: string | null;
  /** Real scoring is Milestone 20's evaluation framework; MVP default is `UNEVALUATED`, displayed honestly rather than implying an untested skill has been tested. */
  readonly evaluationStatus: SkillEvaluationStatus;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface CreateSkillDefinitionInput {
  id: string;
  organizationId: string;
  name: string;
  actionType?: string | null;
  description?: string;
  requiredConnectors?: readonly IntegrationProvider[];
  riskCategory: SkillRiskCategory;
  approvalPolicy: SkillApprovalPolicy;
  costEstimate?: string | null;
  now: Date;
}

export function createSkillDefinition({
  id,
  organizationId,
  name,
  actionType = null,
  description = '',
  requiredConnectors = [],
  riskCategory,
  approvalPolicy,
  costEstimate = null,
  now,
}: CreateSkillDefinitionInput): SkillDefinition {
  return {
    id,
    organizationId,
    name: assertNonEmptyString(name, 'Skill name', { min: 2, max: 100 }),
    version: 1,
    actionType,
    description: description.trim(),
    requiredConnectors,
    riskCategory,
    approvalPolicy,
    costEstimate,
    evaluationStatus: 'UNEVALUATED',
    createdAt: now,
    updatedAt: now,
  };
}

export interface UpdateSkillDefinitionInput {
  name?: string;
  description?: string;
  requiredConnectors?: readonly IntegrationProvider[];
  riskCategory?: SkillRiskCategory;
  approvalPolicy?: SkillApprovalPolicy;
  costEstimate?: string | null;
}

export function updateSkillDefinition(
  skill: SkillDefinition,
  input: UpdateSkillDefinitionInput,
  now: Date,
): SkillDefinition {
  return {
    ...skill,
    ...(input.name === undefined
      ? {}
      : { name: assertNonEmptyString(input.name, 'Skill name', { min: 2, max: 100 }) }),
    ...(input.description === undefined ? {} : { description: input.description.trim() }),
    ...(input.requiredConnectors === undefined ? {} : { requiredConnectors: input.requiredConnectors }),
    ...(input.riskCategory === undefined ? {} : { riskCategory: input.riskCategory }),
    ...(input.approvalPolicy === undefined ? {} : { approvalPolicy: input.approvalPolicy }),
    ...(input.costEstimate === undefined ? {} : { costEstimate: input.costEstimate }),
    version: skill.version + 1,
    updatedAt: now,
  };
}
