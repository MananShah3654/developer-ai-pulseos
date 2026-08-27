/**
 * Domain events (§16) — for work that benefits from asynchronous
 * processing. Events carry ids, not large payloads: a consumer that needs
 * more re-reads the entity by id rather than trusting a stale copy embedded
 * in the event.
 */

export const DOMAIN_EVENT_TYPES = [
  'work.proposed',
  'work.created',
  'work.updated',
  'work.blocked',
  'approval.requested',
  'approval.resolved',
  'jira.issue.created',
  'jira.issue.updated',
  'github.pr.opened',
  'github.pr.updated',
  'github.pr.merged',
  'document.uploaded',
  'document.analyzed',
  'meeting.uploaded',
  'meeting.transcribed',
  'meeting.analyzed',
] as const;
export type DomainEventType = (typeof DOMAIN_EVENT_TYPES)[number];

export interface DomainEvent {
  readonly id: string;
  readonly type: DomainEventType;
  readonly organizationId: string;
  readonly actorId: string | null;
  readonly entityId: string | null;
  readonly occurredAt: Date;
  readonly correlationId: string;
  readonly payload: Record<string, unknown>;
}

export interface CreateDomainEventInput {
  id: string;
  type: DomainEventType;
  organizationId: string;
  actorId?: string | null;
  entityId?: string | null;
  correlationId: string;
  payload?: Record<string, unknown>;
  now: Date;
}

export function createDomainEvent({
  id,
  type,
  organizationId,
  actorId = null,
  entityId = null,
  correlationId,
  payload = {},
  now,
}: CreateDomainEventInput): DomainEvent {
  return { id, type, organizationId, actorId, entityId, occurredAt: now, correlationId, payload };
}
