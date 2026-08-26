import type {
  Project,
  ProjectMember,
  Release,
  Requirement,
  TenantContext,
  WorkItem,
  WorkItemStatus,
} from '@pulseos/domain';

/**
 * Repository interfaces for the work system (§6.1, §11).
 *
 * Unlike the identity ports, every method here is tenant-scoped: there is no
 * legitimate reason to read a project or work item before a TenantContext
 * exists. If a `@precontext` method ever appears in this file it needs the
 * same written justification the identity ports carry.
 */

export interface WorkItemFilter {
  readonly projectId?: string;
  readonly assigneeId?: string;
  readonly statuses?: readonly WorkItemStatus[];
}

export interface ProjectRepository {
  create(ctx: TenantContext, project: Project): Promise<Project>;
  findById(ctx: TenantContext, id: string): Promise<Project | null>;
  findByKey(ctx: TenantContext, key: string): Promise<Project | null>;
  listByOrganization(ctx: TenantContext): Promise<readonly Project[]>;
  update(ctx: TenantContext, project: Project): Promise<Project>;
}

export interface ProjectMemberRepository {
  create(ctx: TenantContext, member: ProjectMember): Promise<ProjectMember>;
  listByProject(ctx: TenantContext, projectId: string): Promise<readonly ProjectMember[]>;
  listByUser(ctx: TenantContext, userId: string): Promise<readonly ProjectMember[]>;
}

export interface WorkItemRepository {
  create(ctx: TenantContext, workItem: WorkItem): Promise<WorkItem>;
  findById(ctx: TenantContext, id: string): Promise<WorkItem | null>;
  list(ctx: TenantContext, filter?: WorkItemFilter): Promise<readonly WorkItem[]>;
  update(ctx: TenantContext, workItem: WorkItem): Promise<WorkItem>;
}

export interface RequirementRepository {
  create(ctx: TenantContext, requirement: Requirement): Promise<Requirement>;
  findById(ctx: TenantContext, id: string): Promise<Requirement | null>;
  listByProject(ctx: TenantContext, projectId: string): Promise<readonly Requirement[]>;
  update(ctx: TenantContext, requirement: Requirement): Promise<Requirement>;
}

export interface ReleaseRepository {
  create(ctx: TenantContext, release: Release): Promise<Release>;
  findById(ctx: TenantContext, id: string): Promise<Release | null>;
  listByProject(ctx: TenantContext, projectId: string): Promise<readonly Release[]>;
  update(ctx: TenantContext, release: Release): Promise<Release>;
}

export interface WorkRepositories {
  projects: ProjectRepository;
  projectMembers: ProjectMemberRepository;
  workItems: WorkItemRepository;
  requirements: RequirementRepository;
  releases: ReleaseRepository;
}
