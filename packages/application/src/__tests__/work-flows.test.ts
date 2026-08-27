import { beforeEach, describe, expect, it } from 'vitest';

import { createInMemoryWorkRepositories } from '@pulseos/database';
import { createRequirement, type Role, type TenantContext } from '@pulseos/domain';
import { AppError } from '@pulseos/shared';

import { fixedClock, sequentialIdGenerator } from '../ports';
import {
  assignWorkItemForContext,
  changePriority,
  changeWorkItemStatus,
  createProjectForContext,
  createWorkItemForContext,
  getWorkItem,
  listProjects,
  listRequirementsForProject,
  listWorkItems,
  type WorkServiceDeps,
} from '../services/work-service';

const NOW = new Date('2026-01-01T00:00:00.000Z');

function ctxFor(roles: Role[], organizationId = 'org_a', userId = 'user_a'): TenantContext {
  return { userId, organizationId, membershipId: `mem_${userId}`, roles };
}

describe('work flows', () => {
  let deps: WorkServiceDeps;
  let ownerCtx: TenantContext;
  let projectId: string;

  beforeEach(async () => {
    deps = {
      work: createInMemoryWorkRepositories(),
      clock: fixedClock(NOW),
      ids: sequentialIdGenerator(),
    };

    ownerCtx = ctxFor(['OWNER']);

    const project = await createProjectForContext(deps, ownerCtx, { name: 'Payment Platform' });
    projectId = project.id;
  });

  describe('projects', () => {
    it('derives a key from the name', async () => {
      const projects = await listProjects(deps, ownerCtx);

      expect(projects[0]?.key).toBe('PP');
      expect(projects[0]?.status).toBe('ACTIVE');
    });

    it('refuses a duplicate key in the same organization', async () => {
      await expect(
        createProjectForContext(deps, ownerCtx, { name: 'Other', key: 'PP' }),
      ).rejects.toThrowError(/already used in this organization/);
    });

    it('allows the same key in a different organization', async () => {
      const otherCtx = ctxFor(['OWNER'], 'org_b', 'user_b');

      const project = await createProjectForContext(deps, otherCtx, {
        name: 'Payment Platform',
      });

      expect(project.key).toBe('PP');
    });

    it('refuses project creation without project.create', async () => {
      await expect(
        createProjectForContext(deps, ctxFor(['DEVELOPER']), { name: 'Sneaky' }),
      ).rejects.toThrowError(/Missing permission/);
    });
  });

  describe('work items', () => {
    async function newItem(ctx = ownerCtx) {
      return createWorkItemForContext(deps, ctx, {
        projectId,
        type: 'TASK',
        title: 'Add refund endpoint',
      });
    }

    it('records the creator as reporter and starts in the backlog', async () => {
      const item = await newItem();

      expect(item.reporterId).toBe(ownerCtx.userId);
      expect(item.status).toBe('BACKLOG');
      expect(item.externalLinks).toEqual([]);
    });

    it('refuses to attach a work item to another tenant project', async () => {
      const otherCtx = ctxFor(['OWNER'], 'org_b', 'user_b');

      await expect(
        createWorkItemForContext(deps, otherCtx, {
          projectId,
          type: 'TASK',
          title: 'Reach into org A',
        }),
      ).rejects.toThrowError(AppError);
    });

    it('enforces the transition table server-side', async () => {
      const item = await newItem();

      await expect(changeWorkItemStatus(deps, ownerCtx, item.id, 'DONE')).rejects.toThrowError(
        /Cannot move work item/,
      );

      const moved = await changeWorkItemStatus(deps, ownerCtx, item.id, 'TODO');
      expect(moved.status).toBe('TODO');

      // And the rejected transition did not persist.
      expect((await getWorkItem(deps, ownerCtx, item.id)).status).toBe('TODO');
    });

    it('refuses a status change without work.change_status', async () => {
      const item = await newItem();

      await expect(
        changeWorkItemStatus(deps, ctxFor(['CLIENT']), item.id, 'TODO'),
      ).rejects.toThrowError(/Missing permission/);
    });

    it('lets a developer claim work but not hand it to someone else', async () => {
      const item = await newItem();
      const developerCtx = ctxFor(['DEVELOPER'], 'org_a', 'user_dev');

      const claimed = await assignWorkItemForContext(
        deps,
        developerCtx,
        item.id,
        developerCtx.userId,
      );
      expect(claimed.assigneeId).toBe('user_dev');

      await expect(
        assignWorkItemForContext(deps, developerCtx, item.id, 'user_someone_else'),
      ).rejects.toThrowError(/Missing permission/);
    });

    it('refuses a priority change without work.change_priority', async () => {
      const item = await newItem();

      await expect(
        changePriority(deps, ctxFor(['DEVELOPER']), item.id, 'CRITICAL'),
      ).rejects.toThrowError(/Missing permission/);

      expect((await changePriority(deps, ownerCtx, item.id, 'CRITICAL')).priority).toBe('CRITICAL');
    });

    it('filters by project, assignee, and status', async () => {
      const first = await newItem();
      await changeWorkItemStatus(deps, ownerCtx, first.id, 'TODO');
      await assignWorkItemForContext(deps, ownerCtx, first.id, 'user_dev');
      await newItem();

      expect(await listWorkItems(deps, ownerCtx, { projectId })).toHaveLength(2);
      expect(await listWorkItems(deps, ownerCtx, { assigneeId: 'user_dev' })).toHaveLength(1);
      expect(await listWorkItems(deps, ownerCtx, { statuses: ['TODO'] })).toHaveLength(1);
      expect(await listWorkItems(deps, ownerCtx, { statuses: ['DONE'] })).toHaveLength(0);
    });
  });

  describe('cross-tenant access', () => {
    it('never lists another organization work items', async () => {
      await createWorkItemForContext(deps, ownerCtx, {
        projectId,
        type: 'TASK',
        title: 'Alpha internal work',
      });

      const otherCtx = ctxFor(['OWNER'], 'org_b', 'user_b');

      expect(await listWorkItems(deps, otherCtx)).toHaveLength(0);
      expect(await listProjects(deps, otherCtx)).toHaveLength(0);
    });

    it('refuses to read another organization work item by id', async () => {
      const item = await createWorkItemForContext(deps, ownerCtx, {
        projectId,
        type: 'BUG',
        title: 'Alpha only bug',
      });

      const otherCtx = ctxFor(['OWNER'], 'org_b', 'user_b');

      await expect(getWorkItem(deps, otherCtx, item.id)).rejects.toThrowError(
        /Cross-tenant workItem/,
      );
    });

    it('refuses to move another organization work item', async () => {
      const item = await createWorkItemForContext(deps, ownerCtx, {
        projectId,
        type: 'TASK',
        title: 'Alpha only task',
      });

      const otherCtx = ctxFor(['OWNER'], 'org_b', 'user_b');

      await expect(changeWorkItemStatus(deps, otherCtx, item.id, 'TODO')).rejects.toThrowError(
        /Cross-tenant workItem/,
      );

      expect((await getWorkItem(deps, ownerCtx, item.id)).status).toBe('BACKLOG');
    });
  });

  describe('requirements', () => {
    it('lists requirements scoped to the given project', async () => {
      const requirement = createRequirement({
        id: 'req_1',
        organizationId: ownerCtx.organizationId,
        projectId,
        title: 'Refunds must settle within 24 hours',
        now: NOW,
      });

      await deps.work.requirements.create(ownerCtx, requirement);

      const otherProject = await createProjectForContext(deps, ownerCtx, { name: 'Other' });

      expect(await listRequirementsForProject(deps, ownerCtx, projectId)).toEqual([requirement]);
      expect(await listRequirementsForProject(deps, ownerCtx, otherProject.id)).toEqual([]);
    });

    it('does not leak another organization requirements for the same project id', async () => {
      const requirement = createRequirement({
        id: 'req_1',
        organizationId: ownerCtx.organizationId,
        projectId,
        title: 'Refunds must settle within 24 hours',
        now: NOW,
      });

      await deps.work.requirements.create(ownerCtx, requirement);

      const otherCtx = ctxFor(['OWNER'], 'org_b', 'user_b');

      expect(await listRequirementsForProject(deps, otherCtx, projectId)).toEqual([]);
    });
  });
});
