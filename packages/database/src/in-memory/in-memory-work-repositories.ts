import { assertTenantOwned } from '@pulseos/auth';
import type {
  Project,
  ProjectMember,
  Release,
  Requirement,
  TenantContext,
  WorkItem,
} from '@pulseos/domain';
import { conflictError } from '@pulseos/shared';

import type {
  ProjectMemberRepository,
  ProjectRepository,
  ReleaseRepository,
  RequirementRepository,
  WorkItemFilter,
  WorkItemRepository,
  WorkRepositories,
} from '../repositories/work-ports';

/**
 * In-memory work-system repositories.
 *
 * TEST AND LOCAL DEVELOPMENT ONLY — a clearly labeled adapter, not a database.
 *
 * Every entity here is tenant-owned and carries `organizationId`, so the
 * guards are identical across all five. They live in one generic store rather
 * than being copied five times: a tenant check that is written once cannot be
 * forgotten in the fifth copy.
 */

interface TenantOwned {
  readonly id: string;
  readonly organizationId: string;
}

export function clone<T>(value: T): T {
  return structuredClone(value);
}

/** Exported so the AI and integration repositories (Milestones 5-6) reuse it instead of copying it a sixth time. */
export class InMemoryTenantStore<T extends TenantOwned> {
  protected readonly items = new Map<string, T>();

  constructor(private readonly entityName: string) {}

  async create(ctx: TenantContext, entity: T): Promise<T> {
    assertTenantOwned(ctx, entity, this.entityName);

    if (this.items.has(entity.id)) {
      throw conflictError(`${this.entityName} ${entity.id} already exists`, {
        code: `${this.entityName}.id_taken`,
      });
    }

    this.items.set(entity.id, clone(entity));
    return clone(entity);
  }

  async findById(ctx: TenantContext, id: string): Promise<T | null> {
    const entity = this.items.get(id);
    if (entity === undefined) return null;

    assertTenantOwned(ctx, entity, this.entityName);
    return clone(entity);
  }

  async update(ctx: TenantContext, entity: T): Promise<T> {
    assertTenantOwned(ctx, entity, this.entityName);

    this.items.set(entity.id, clone(entity));
    return clone(entity);
  }

  protected all(ctx: TenantContext): T[] {
    return [...this.items.values()]
      .filter((entity) => entity.organizationId === ctx.organizationId)
      .map(clone);
  }
}

export class InMemoryProjectRepository
  extends InMemoryTenantStore<Project>
  implements ProjectRepository
{
  constructor() {
    super('project');
  }

  async findByKey(ctx: TenantContext, key: string): Promise<Project | null> {
    return this.all(ctx).find((project) => project.key === key.toUpperCase()) ?? null;
  }

  async listByOrganization(ctx: TenantContext): Promise<readonly Project[]> {
    return this.all(ctx).sort((left, right) => left.name.localeCompare(right.name));
  }
}

export class InMemoryProjectMemberRepository
  extends InMemoryTenantStore<ProjectMember>
  implements ProjectMemberRepository
{
  constructor() {
    super('projectMember');
  }

  async listByProject(ctx: TenantContext, projectId: string): Promise<readonly ProjectMember[]> {
    return this.all(ctx).filter((member) => member.projectId === projectId);
  }

  async listByUser(ctx: TenantContext, userId: string): Promise<readonly ProjectMember[]> {
    return this.all(ctx).filter((member) => member.userId === userId);
  }
}

export class InMemoryWorkItemRepository
  extends InMemoryTenantStore<WorkItem>
  implements WorkItemRepository
{
  constructor() {
    super('workItem');
  }

  async list(ctx: TenantContext, filter: WorkItemFilter = {}): Promise<readonly WorkItem[]> {
    return this.all(ctx)
      .filter((item) => filter.projectId === undefined || item.projectId === filter.projectId)
      .filter((item) => filter.assigneeId === undefined || item.assigneeId === filter.assigneeId)
      .filter((item) => filter.statuses === undefined || filter.statuses.includes(item.status))
      .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime());
  }
}

export class InMemoryRequirementRepository
  extends InMemoryTenantStore<Requirement>
  implements RequirementRepository
{
  constructor() {
    super('requirement');
  }

  async listByProject(ctx: TenantContext, projectId: string): Promise<readonly Requirement[]> {
    return this.all(ctx).filter((requirement) => requirement.projectId === projectId);
  }
}

export class InMemoryReleaseRepository
  extends InMemoryTenantStore<Release>
  implements ReleaseRepository
{
  constructor() {
    super('release');
  }

  async listByProject(ctx: TenantContext, projectId: string): Promise<readonly Release[]> {
    return this.all(ctx).filter((release) => release.projectId === projectId);
  }
}

export function createInMemoryWorkRepositories(): WorkRepositories {
  return {
    projects: new InMemoryProjectRepository(),
    projectMembers: new InMemoryProjectMemberRepository(),
    workItems: new InMemoryWorkItemRepository(),
    requirements: new InMemoryRequirementRepository(),
    releases: new InMemoryReleaseRepository(),
  };
}
