/**
 * `KnowledgeItem` (§79, Milestone 18) — one normalized shape for external
 * content PulseOS has ingested, regardless of source: a Confluence page
 * and a Slack message are both "a piece of external content that can be
 * pointed at work," so they share one collection with a `type`
 * discriminant rather than a `ConfluencePage` entity and a `Message`
 * entity duplicating the same fields.
 */

export const KNOWLEDGE_ITEM_TYPES = ['CONFLUENCE_PAGE', 'SLACK_MESSAGE'] as const;
export type KnowledgeItemType = (typeof KNOWLEDGE_ITEM_TYPES)[number];

export function isKnowledgeItemType(value: unknown): value is KnowledgeItemType {
  return typeof value === 'string' && (KNOWLEDGE_ITEM_TYPES as readonly string[]).includes(value);
}

const MAX_EXCERPT_LENGTH = 2000;

export interface KnowledgeItem {
  readonly id: string;
  readonly organizationId: string;
  /** The one PulseOS project this connector scope is bound to — "do not ingest an entire tenant" is structural, not a filter applied after the fact. */
  readonly projectId: string;
  readonly integrationAccountId: string;
  readonly type: KnowledgeItemType;
  /** Dedup key alongside (organizationId, type) — a resync updates the existing item rather than creating a duplicate. */
  readonly externalId: string;
  readonly title: string;
  readonly url: string | null;
  readonly excerpt: string;
  readonly authorExternalName: string | null;
  readonly sourceUpdatedAt: Date;
  readonly syncedAt: Date;
  readonly createdAt: Date;
}

export interface CreateKnowledgeItemInput {
  id: string;
  organizationId: string;
  projectId: string;
  integrationAccountId: string;
  type: KnowledgeItemType;
  externalId: string;
  title: string;
  url?: string | null;
  excerpt: string;
  authorExternalName?: string | null;
  sourceUpdatedAt: Date;
  now: Date;
}

export function createKnowledgeItem({
  id,
  organizationId,
  projectId,
  integrationAccountId,
  type,
  externalId,
  title,
  url = null,
  excerpt,
  authorExternalName = null,
  sourceUpdatedAt,
  now,
}: CreateKnowledgeItemInput): KnowledgeItem {
  return {
    id,
    organizationId,
    projectId,
    integrationAccountId,
    type,
    externalId,
    title,
    url,
    excerpt: excerpt.length > MAX_EXCERPT_LENGTH ? `${excerpt.slice(0, MAX_EXCERPT_LENGTH)}…` : excerpt,
    authorExternalName,
    sourceUpdatedAt,
    syncedAt: now,
    createdAt: now,
  };
}

/** Refreshes an already-ingested item on resync — same identity, new content/timestamp. */
export function refreshKnowledgeItem(
  item: KnowledgeItem,
  update: { title: string; excerpt: string; sourceUpdatedAt: Date },
  now: Date,
): KnowledgeItem {
  return {
    ...item,
    title: update.title,
    excerpt:
      update.excerpt.length > MAX_EXCERPT_LENGTH
        ? `${update.excerpt.slice(0, MAX_EXCERPT_LENGTH)}…`
        : update.excerpt,
    sourceUpdatedAt: update.sourceUpdatedAt,
    syncedAt: now,
  };
}
