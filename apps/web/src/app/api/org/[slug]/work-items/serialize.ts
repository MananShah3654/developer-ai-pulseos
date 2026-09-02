import { allowedTransitionsFrom, type WorkItem } from '@pulseos/domain';

/**
 * The wire shape of a work item.
 *
 * Dates become ISO strings here, at the API boundary, which is the only place
 * that conversion belongs — the domain keeps `Date` and Firestore keeps
 * `Timestamp`.
 *
 * `allowedTransitions` is included so a client can render exactly the moves
 * the server will accept, without shipping a second copy of the transition
 * table that could drift from the real one.
 */
export function serializeWorkItem(workItem: WorkItem) {
  return {
    id: workItem.id,
    projectId: workItem.projectId,
    type: workItem.type,
    title: workItem.title,
    description: workItem.description,
    status: workItem.status,
    priority: workItem.priority,
    assigneeId: workItem.assigneeId,
    reporterId: workItem.reporterId,
    dueAt: workItem.dueAt?.toISOString() ?? null,
    source: workItem.source,
    externalLinks: workItem.externalLinks,
    failedTestCount: workItem.failedTestCount,
    allowedTransitions: allowedTransitionsFrom(workItem.status),
    createdAt: workItem.createdAt.toISOString(),
    updatedAt: workItem.updatedAt.toISOString(),
  };
}
