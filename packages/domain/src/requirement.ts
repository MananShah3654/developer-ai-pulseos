import { assertNonEmptyString } from './validation';

/**
 * Requirements and their evidence (§12).
 *
 * A requirement preserves its origin, so that "why does this task exist?" has
 * an answer that points at a meeting timestamp or a document page rather than
 * at whoever typed it in.
 */

export const EVIDENCE_SOURCE_TYPES = ['MEETING', 'DOCUMENT', 'CHAT', 'CLIENT_FEEDBACK'] as const;
export type EvidenceSourceType = (typeof EVIDENCE_SOURCE_TYPES)[number];

export interface EvidenceReference {
  readonly sourceType: EvidenceSourceType;
  readonly sourceId: string;
  readonly timestampStartSeconds: number | null;
  readonly timestampEndSeconds: number | null;
  readonly pageNumber: number | null;
  readonly summary: string | null;
}

export interface AcceptanceCriterion {
  readonly id: string;
  readonly text: string;
  readonly satisfied: boolean;
}

export const REQUIREMENT_STATUSES = ['DRAFT', 'APPROVED', 'IMPLEMENTED', 'VERIFIED'] as const;
export type RequirementStatus = (typeof REQUIREMENT_STATUSES)[number];

export interface Requirement {
  readonly id: string;
  readonly organizationId: string;
  readonly projectId: string;
  readonly title: string;
  readonly description: string;
  readonly acceptanceCriteria: readonly AcceptanceCriterion[];
  readonly evidence: readonly EvidenceReference[];
  readonly status: RequirementStatus;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface CreateRequirementInput {
  id: string;
  organizationId: string;
  projectId: string;
  title: string;
  description?: string;
  acceptanceCriteria?: readonly AcceptanceCriterion[];
  evidence?: readonly EvidenceReference[];
  now: Date;
}

export function createRequirement({
  id,
  organizationId,
  projectId,
  title,
  description = '',
  acceptanceCriteria = [],
  evidence = [],
  now,
}: CreateRequirementInput): Requirement {
  return {
    id,
    organizationId,
    projectId,
    title: assertNonEmptyString(title, 'Requirement title', { min: 3, max: 200 }),
    description: description.trim(),
    acceptanceCriteria,
    evidence,
    status: 'DRAFT',
    createdAt: now,
    updatedAt: now,
  };
}

export function evidenceReference(
  input: Partial<EvidenceReference> & Pick<EvidenceReference, 'sourceType' | 'sourceId'>,
): EvidenceReference {
  return {
    sourceType: input.sourceType,
    sourceId: input.sourceId,
    timestampStartSeconds: input.timestampStartSeconds ?? null,
    timestampEndSeconds: input.timestampEndSeconds ?? null,
    pageNumber: input.pageNumber ?? null,
    summary: input.summary ?? null,
  };
}
