import { authorize } from '@pulseos/auth';
import type { WorkItemFilter, WorkRepositories } from '@pulseos/database';
import {
  assignWorkItem,
  changeWorkItemPriority,
  createProject,
  createWorkItem,
  markWorkItemTestFailed,
  type Priority,
  type Project,
  type Requirement,
  type TenantContext,
  transitionWorkItem,
  updateWorkItemDetails,
  type UpdateWorkItemDetailsInput,
  type WorkItem,
  type WorkItemStatus,
  type WorkItemType,
  type WorkSource,
} from '@pulseos/domain';
import { conflictError, notFoundError } from '@pulseos/shared';

import type { Clock, IdGenerator } from '../ports';

/**
 * Project and work-item services (§11, §47).
 *
 * Every function authorizes before it reads or writes, and every repository
 * call is tenant-scoped. Status transitions are validated here, server-side:
 * the UI offering a transition is not what makes it legal (Milestone 2).
 */
export interface WorkServiceDeps {
  readonly work: WorkRepositories;
  readonly clock: Clock;
  readonly ids: IdGenerator;
}

export interface CreateProjectServiceInput {
  readonly name: string;
  readonly key?: string;
  readonly description?: string | null;
}

export async function createProjectForContext(
  { work, clock, ids }: WorkServiceDeps,
  ctx: TenantContext,
  input: CreateProjectServiceInput,
): Promise<Project> {
  authorize(ctx, 'project.create');

  const project = createProject({
    id: ids.next('proj'),
    organizationId: ctx.organizationId,
    name: input.name,
    ...(input.key === undefined ? {} : { key: input.key }),
    description: input.description ?? null,
    createdByUserId: ctx.userId,
    now: clock.now(),
  });

  const existing = await work.projects.findByKey(ctx, project.key);

  if (existing !== null) {
    throw conflictError(`Project key ${project.key} is already used in this organization`, {
      code: 'project.key_taken',
      userMessage: `The project key ${project.key} is already in use. Choose another.`,
    });
  }

  return work.projects.create(ctx, project);
}

export async function listProjects(
  { work }: WorkServiceDeps,
  ctx: TenantContext,
): Promise<readonly Project[]> {
  authorize(ctx, 'project.read');

  return work.projects.listByOrganization(ctx);
}

export async function getProject(
  { work }: WorkServiceDeps,
  ctx: TenantContext,
  projectId: string,
): Promise<Project> {
  authorize(ctx, 'project.read');

  const project = await work.projects.findById(ctx, projectId);

  if (project === null) {
    throw notFoundError(`Project ${projectId} not found`, { code: 'project.not_found' });
  }

  return project;
}

export interface CreateWorkItemServiceInput {
  readonly projectId: string;
  readonly type: WorkItemType;
  readonly title: string;
  readonly description?: string | null;
  readonly priority?: Priority;
  readonly assigneeId?: string | null;
  readonly dueAt?: Date | null;
  /** Defaults to `MANUAL`. Milestones 6-8 pass `JIRA`/`GITHUB`/`DOCUMENT`/`AI` when the item didn't originate from a person typing it in. */
  readonly source?: WorkSource;
}

export async function createWorkItemForContext(
  deps: WorkServiceDeps,
  ctx: TenantContext,
  input: CreateWorkItemServiceInput,
): Promise<WorkItem> {
  authorize(ctx, 'work.create');

  // Confirms the project exists *and* belongs to this tenant before a work
  // item can be attached to it.
  await getProject(deps, ctx, input.projectId);

  if (input.assigneeId != null && input.assigneeId !== ctx.userId) {
    authorize(ctx, 'work.assign');
  }

  const workItem = createWorkItem({
    id: deps.ids.next('work'),
    organizationId: ctx.organizationId,
    projectId: input.projectId,
    type: input.type,
    title: input.title,
    description: input.description ?? null,
    ...(input.priority === undefined ? {} : { priority: input.priority }),
    assigneeId: input.assigneeId ?? null,
    reporterId: ctx.userId,
    dueAt: input.dueAt ?? null,
    ...(input.source === undefined ? {} : { source: input.source }),
    now: deps.clock.now(),
  });

  return deps.work.workItems.create(ctx, workItem);
}

export async function listWorkItems(
  { work }: WorkServiceDeps,
  ctx: TenantContext,
  filter: WorkItemFilter = {},
): Promise<readonly WorkItem[]> {
  authorize(ctx, 'work.read');

  return work.workItems.list(ctx, filter);
}

export async function getWorkItem(
  { work }: WorkServiceDeps,
  ctx: TenantContext,
  workItemId: string,
): Promise<WorkItem> {
  authorize(ctx, 'work.read');

  const workItem = await work.workItems.findById(ctx, workItemId);

  if (workItem === null) {
    throw notFoundError(`Work item ${workItemId} not found`, { code: 'work_item.not_found' });
  }

  return workItem;
}

/**
 * Moves a work item to a new status.
 *
 * The transition table lives in the domain layer and is applied here, so an
 * API client that never renders a UI is held to exactly the same rules.
 *
 * A move to `FAILED` goes through `markWorkItemTestFailed` rather than
 * `transitionWorkItem` directly — the only difference is that it also
 * increments `failedTestCount` (§35, Milestone 11), which is what
 * distinguishes "Ready to Test" from "Retest" in the QA workspace.
 */
export async function changeWorkItemStatus(
  deps: WorkServiceDeps,
  ctx: TenantContext,
  workItemId: string,
  status: WorkItemStatus,
): Promise<WorkItem> {
  authorize(ctx, 'work.change_status');

  const workItem = await getWorkItem(deps, ctx, workItemId);
  const now = deps.clock.now();

  const updated =
    status === 'FAILED' ? markWorkItemTestFailed(workItem, now) : transitionWorkItem(workItem, status, now);

  return deps.work.workItems.update(ctx, updated);
}

export async function assignWorkItemForContext(
  deps: WorkServiceDeps,
  ctx: TenantContext,
  workItemId: string,
  assigneeId: string | null,
): Promise<WorkItem> {
  // Claiming an unassigned item for yourself is not the same act as handing
  // work to someone else, and only the latter needs work.assign.
  if (assigneeId === ctx.userId) {
    authorize(ctx, 'work.read');
  } else {
    authorize(ctx, 'work.assign');
  }

  const workItem = await getWorkItem(deps, ctx, workItemId);

  return deps.work.workItems.update(ctx, assignWorkItem(workItem, assigneeId, deps.clock.now()));
}

export async function changePriority(
  deps: WorkServiceDeps,
  ctx: TenantContext,
  workItemId: string,
  priority: Priority,
): Promise<WorkItem> {
  authorize(ctx, 'work.change_priority');

  const workItem = await getWorkItem(deps, ctx, workItemId);

  return deps.work.workItems.update(
    ctx,
    changeWorkItemPriority(workItem, priority, deps.clock.now()),
  );
}

export async function updateWorkItem(
  deps: WorkServiceDeps,
  ctx: TenantContext,
  workItemId: string,
  input: UpdateWorkItemDetailsInput,
): Promise<WorkItem> {
  authorize(ctx, 'work.create');

  const workItem = await getWorkItem(deps, ctx, workItemId);

  return deps.work.workItems.update(ctx, updateWorkItemDetails(workItem, input, deps.clock.now()));
}

/**
 * Requirements for a project (§12).
 *
 * There is no `WorkItem -> Requirement` link in the Milestone 2 data model
 * yet, so this is project-level context only — not evidence for any one
 * work item. Milestone 8/9 (document/meeting intelligence) is what adds
 * requirement-to-task traceability.
 */
export async function listRequirementsForProject(
  { work }: WorkServiceDeps,
  ctx: TenantContext,
  projectId: string,
): Promise<readonly Requirement[]> {
  authorize(ctx, 'requirement.read');

  return work.requirements.listByProject(ctx, projectId);
}
