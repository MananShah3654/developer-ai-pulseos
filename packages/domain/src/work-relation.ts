/**
 * `WorkRelation` (§78, Milestone 17) — the unified work graph's one real
 * edge type. Every node it points at is an existing, already-tenant-scoped
 * entity (`WorkItem`, `Requirement`, `Commitment`, `Goal`,
 * `JiraIssueSnapshot`, `PullRequestSnapshot`, `CodingRun`, `Release`,
 * `TestRun`, `Outcome`, `AgentDefinition`, `User`) — this file adds the
 * connective tissue between them, not new copies of them.
 */

export const WORK_RELATION_NODE_TYPES = [
  'GOAL',
  'COMMITMENT',
  'REQUIREMENT',
  'WORK_ITEM',
  'MEETING',
  'DOCUMENT',
  'JIRA_ISSUE',
  'CODING_RUN',
  'PULL_REQUEST',
  'TEST_RUN',
  'RELEASE',
  'OUTCOME',
  'AGENT_DEFINITION',
  'USER',
  'KNOWLEDGE_ITEM',
] as const;
export type WorkRelationNodeType = (typeof WORK_RELATION_NODE_TYPES)[number];

export function isWorkRelationNodeType(value: unknown): value is WorkRelationNodeType {
  return typeof value === 'string' && (WORK_RELATION_NODE_TYPES as readonly string[]).includes(value);
}

/**
 * Fixed edge directions (documented in architecture §78, not left
 * ambiguous): COMMITMENT-DECIDED->WORK_ITEM, REQUIREMENT-REQUIRES->WORK_ITEM,
 * MEETING|DOCUMENT-CREATED->WORK_ITEM, WORK_ITEM-ASSIGNED_TO->USER|AGENT_DEFINITION,
 * WORK_ITEM-IMPLEMENTED_BY->JIRA_ISSUE|PULL_REQUEST|CODING_RUN,
 * WORK_ITEM-VERIFIED_BY->TEST_RUN, WORK_ITEM-DELIVERED_BY->OUTCOME.
 * BLOCKS/DEPLOYED_AS/CAUSED are declared for a future real data source
 * (no backfill exists for them today — see §78's own "Explicitly not done").
 */
export const WORK_RELATION_TYPES = [
  'DECIDED',
  'REQUIRES',
  'CREATED',
  'BLOCKS',
  'ASSIGNED_TO',
  'IMPLEMENTED_BY',
  'VERIFIED_BY',
  'DEPLOYED_AS',
  'CAUSED',
  'DELIVERED_BY',
  /** KNOWLEDGE_ITEM-MENTIONS->WORK_ITEM (§79, Milestone 18) — a Confluence page or Slack message references a work item via a deterministic Jira-key match. */
  'MENTIONS',
] as const;
export type WorkRelationType = (typeof WORK_RELATION_TYPES)[number];

export function isWorkRelationType(value: unknown): value is WorkRelationType {
  return typeof value === 'string' && (WORK_RELATION_TYPES as readonly string[]).includes(value);
}

export const RELATION_PROVENANCE = ['HUMAN_CONFIRMED', 'SYSTEM_DERIVED', 'AI_INFERRED'] as const;
export type RelationProvenance = (typeof RELATION_PROVENANCE)[number];

export interface WorkRelation {
  readonly id: string;
  readonly organizationId: string;
  readonly projectId: string | null;
  readonly sourceType: WorkRelationNodeType;
  readonly sourceId: string;
  readonly relationType: WorkRelationType;
  readonly targetType: WorkRelationNodeType;
  readonly targetId: string;
  readonly provenance: RelationProvenance;
  /** 1.0 for a structural fact derived from an existing foreign key/link; lower for anything inferred. */
  readonly confidence: number;
  readonly validFrom: Date;
  /** null while current; set (never deleted) on invalidation — history stays queryable. */
  readonly validTo: Date | null;
  readonly createdByUserId: string | null;
  readonly createdByAgentRunId: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface CreateWorkRelationInput {
  id: string;
  organizationId: string;
  projectId?: string | null;
  sourceType: WorkRelationNodeType;
  sourceId: string;
  relationType: WorkRelationType;
  targetType: WorkRelationNodeType;
  targetId: string;
  provenance: RelationProvenance;
  confidence?: number;
  createdByUserId?: string | null;
  createdByAgentRunId?: string | null;
  now: Date;
}

export function createWorkRelation({
  id,
  organizationId,
  projectId = null,
  sourceType,
  sourceId,
  relationType,
  targetType,
  targetId,
  provenance,
  confidence = 1,
  createdByUserId = null,
  createdByAgentRunId = null,
  now,
}: CreateWorkRelationInput): WorkRelation {
  return {
    id,
    organizationId,
    projectId,
    sourceType,
    sourceId,
    relationType,
    targetType,
    targetId,
    provenance,
    confidence: Math.max(0, Math.min(1, confidence)),
    validFrom: now,
    validTo: null,
    createdByUserId,
    createdByAgentRunId,
    createdAt: now,
    updatedAt: now,
  };
}

export function isWorkRelationValid(relation: WorkRelation, now: Date): boolean {
  return relation.validTo === null || relation.validTo.getTime() > now.getTime();
}

/** Invalidates rather than deletes — the edge's history stays queryable (§78). A no-op if already invalid. */
export function invalidateWorkRelation(relation: WorkRelation, now: Date): WorkRelation {
  if (!isWorkRelationValid(relation, now)) return relation;
  return { ...relation, validTo: now, updatedAt: now };
}

/** True when two relations describe the same edge (dedup key) — provenance/confidence/timestamps don't factor in. */
export function isSameWorkRelation(a: WorkRelation, b: WorkRelation): boolean {
  return (
    a.organizationId === b.organizationId &&
    a.sourceType === b.sourceType &&
    a.sourceId === b.sourceId &&
    a.relationType === b.relationType &&
    a.targetType === b.targetType &&
    a.targetId === b.targetId
  );
}
