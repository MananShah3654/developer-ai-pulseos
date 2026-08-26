import type { TenantContext } from '@pulseos/domain';
import {
  createProject,
  createRelease,
  createWorkItem,
  type Priority,
  type WorkItemStatus,
  type WorkItemType,
} from '@pulseos/domain';
import { conflictError } from '@pulseos/shared';

import type { ServiceDeps } from './identity-service';
import type { WorkServiceDeps } from './work-service';

/**
 * Demo data (§59).
 *
 * Written as a function rather than a standalone script so it can be unit
 * tested and invoked from an emulator-guarded route, instead of living in a
 * runner that nothing verifies.
 *
 * DEMO MODE MUST BE CLEARLY LABELED (§59). Every seeded work item carries the
 * `[demo]` prefix, and the project description says so, so that seeded data
 * can never be mistaken for real work in a screenshot or a dashboard.
 */

export const DEMO_PROJECT_NAME = 'Payment Platform';
export const DEMO_LABEL = '[demo]';

interface SeedItem {
  readonly title: string;
  readonly type: WorkItemType;
  readonly status: WorkItemStatus;
  readonly priority: Priority;
  readonly assigneeSlot: number | null;
}

/**
 * The §59 seed set: a critical task, a blocked task, a PR waiting for review,
 * a QA-ready task, completed work, and a release.
 *
 * Statuses are set directly rather than walked through the transition table:
 * this is fixture construction, not a user action, and pretending otherwise
 * would only obscure what the fixture contains.
 */
const SEED_ITEMS: readonly SeedItem[] = [
  {
    title: 'Card payments fail for amounts over 10,000',
    type: 'BUG',
    status: 'IN_PROGRESS',
    priority: 'CRITICAL',
    assigneeSlot: 0,
  },
  {
    title: 'Migrate settlement job to the new ledger',
    type: 'TASK',
    status: 'BLOCKED',
    priority: 'HIGH',
    assigneeSlot: 0,
  },
  {
    title: 'Add refund endpoint',
    type: 'FEATURE',
    status: 'IN_REVIEW',
    priority: 'HIGH',
    assigneeSlot: 1,
  },
  {
    title: 'Support partial refunds in the dashboard',
    type: 'FEATURE',
    status: 'READY_FOR_QA',
    priority: 'MEDIUM',
    assigneeSlot: 1,
  },
  {
    title: 'Retry webhook delivery on 5xx',
    type: 'TASK',
    status: 'TESTING',
    priority: 'MEDIUM',
    assigneeSlot: 0,
  },
  {
    title: 'Upgrade payment SDK to v4',
    type: 'TASK',
    status: 'DONE',
    priority: 'LOW',
    assigneeSlot: 1,
  },
  {
    title: 'Document the reconciliation flow',
    type: 'TASK',
    status: 'DONE',
    priority: 'LOW',
    assigneeSlot: null,
  },
  {
    title: 'Investigate duplicate charge reports',
    type: 'BUG',
    status: 'TODO',
    priority: 'HIGH',
    assigneeSlot: null,
  },
  {
    title: 'Split payout scheduling from the settlement service',
    type: 'EPIC',
    status: 'BACKLOG',
    priority: 'MEDIUM',
    assigneeSlot: null,
  },
];

export interface SeedDemoDataResult {
  readonly projectId: string;
  readonly workItemIds: readonly string[];
  readonly releaseId: string;
}

/**
 * Seeds the demo project into an existing organization.
 *
 * Takes a TenantContext rather than creating an organization, so the caller
 * decides which tenant is being seeded and the tenant guards apply to every
 * write exactly as they would for real data.
 *
 * `developerUserIds` are the members that seeded work is assigned to, so a
 * Developer signing in sees work of their own rather than an empty page.
 */
export async function seedDemoData(
  deps: ServiceDeps & WorkServiceDeps,
  ctx: TenantContext,
  developerUserIds: readonly string[] = [],
): Promise<SeedDemoDataResult> {
  const { work, clock, ids } = deps;
  const now = clock.now();

  const existing = await work.projects.findByKey(ctx, 'PP');

  if (existing !== null) {
    throw conflictError(`Demo data already seeded for organization ${ctx.organizationId}`, {
      code: 'demo.already_seeded',
      userMessage: 'Demo data has already been added to this organization.',
    });
  }

  const project = await work.projects.create(
    ctx,
    createProject({
      id: ids.next('proj'),
      organizationId: ctx.organizationId,
      name: DEMO_PROJECT_NAME,
      key: 'PP',
      description: `${DEMO_LABEL} Seeded demo project. Not real work.`,
      createdByUserId: ctx.userId,
      now,
    }),
  );

  const workItemIds: string[] = [];

  for (const item of SEED_ITEMS) {
    const assigneeId =
      item.assigneeSlot === null ? null : (developerUserIds[item.assigneeSlot] ?? ctx.userId);

    const created = await work.workItems.create(
      ctx,
      createWorkItem({
        id: ids.next('work'),
        organizationId: ctx.organizationId,
        projectId: project.id,
        type: item.type,
        title: `${DEMO_LABEL} ${item.title}`,
        status: item.status,
        priority: item.priority,
        assigneeId,
        reporterId: ctx.userId,
        now,
      }),
    );

    workItemIds.push(created.id);
  }

  const release = await work.releases.create(
    ctx,
    createRelease({
      id: ids.next('rel'),
      organizationId: ctx.organizationId,
      projectId: project.id,
      name: `${DEMO_LABEL} Q1 Payments`,
      version: '1.4.0',
      now,
    }),
  );

  return { projectId: project.id, workItemIds, releaseId: release.id };
}
