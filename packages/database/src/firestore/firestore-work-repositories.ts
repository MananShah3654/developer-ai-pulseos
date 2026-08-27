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
import type { Firestore, Query } from 'firebase-admin/firestore';

import type {
  ProjectMemberRepository,
  ProjectRepository,
  ReleaseRepository,
  RequirementRepository,
  WorkItemFilter,
  WorkItemRepository,
  WorkRepositories,
} from '../repositories/work-ports';
import {
  projectConverter,
  projectMemberConverter,
  releaseConverter,
  requirementConverter,
  workItemConverter,
} from './work-converters';
import { getFirestoreDb, WORK_COLLECTIONS } from './firestore-client';

/**
 * Firestore work-system repositories.
 *
 * Tenant isolation is enforced the same way as in the identity repositories,
 * and for the same reason: the query predicate keeps foreign documents from
 * being fetched, and `assertTenantOwned` keeps a forgotten predicate from
 * leaking one that was.
 *
 * All five entities are tenant-owned with identical guards, so the shared
 * behaviour lives in one generic base — a check written once cannot be
 * omitted from the fifth copy.
 */

interface TenantOwned {
  readonly id: string;
  readonly organizationId: string;
}

interface Converter<T> {
  toDoc(entity: T): Record<string, unknown>;
  fromDoc(id: string, doc: Record<string, unknown>): T;
}

/** Exported so the AI and integration repositories (Milestones 5-6) reuse it instead of copying it a sixth time. */
export class FirestoreTenantStore<T extends TenantOwned> {
  constructor(
    protected readonly db: Firestore,
    protected readonly collection: string,
    protected readonly converter: Converter<T>,
    protected readonly entityName: string,
  ) {}

  async create(ctx: TenantContext, entity: T): Promise<T> {
    assertTenantOwned(ctx, entity, this.entityName);

    try {
      await this.db.collection(this.collection).doc(entity.id).create(this.converter.toDoc(entity));
    } catch (cause) {
      throw conflictError(`${this.entityName} ${entity.id} already exists`, {
        code: `${this.entityName}.id_taken`,
        cause,
      });
    }

    return entity;
  }

  async findById(ctx: TenantContext, id: string): Promise<T | null> {
    const snapshot = await this.db.collection(this.collection).doc(id).get();
    if (!snapshot.exists) return null;

    const data = snapshot.data();
    if (data === undefined) return null;

    return assertTenantOwned(ctx, this.converter.fromDoc(snapshot.id, data), this.entityName);
  }

  async update(ctx: TenantContext, entity: T): Promise<T> {
    assertTenantOwned(ctx, entity, this.entityName);

    await this.db
      .collection(this.collection)
      .doc(entity.id)
      .set(this.converter.toDoc(entity), { merge: true });

    return entity;
  }

  /** Always starts from the tenant predicate, never from an open collection. */
  protected scoped(ctx: TenantContext): Query {
    return this.db.collection(this.collection).where('organizationId', '==', ctx.organizationId);
  }

  protected async runQuery(query: Query): Promise<T[]> {
    const results = await query.get();

    return results.docs.map((doc) => this.converter.fromDoc(doc.id, doc.data()));
  }
}

export class FirestoreProjectRepository
  extends FirestoreTenantStore<Project>
  implements ProjectRepository
{
  constructor(db: Firestore) {
    super(db, WORK_COLLECTIONS.projects, projectConverter, 'project');
  }

  async findByKey(ctx: TenantContext, key: string): Promise<Project | null> {
    const [project] = await this.runQuery(
      this.scoped(ctx).where('key', '==', key.toUpperCase()).limit(1),
    );

    return project ?? null;
  }

  async listByOrganization(ctx: TenantContext): Promise<readonly Project[]> {
    return this.runQuery(this.scoped(ctx));
  }
}

export class FirestoreProjectMemberRepository
  extends FirestoreTenantStore<ProjectMember>
  implements ProjectMemberRepository
{
  constructor(db: Firestore) {
    super(db, WORK_COLLECTIONS.projectMembers, projectMemberConverter, 'projectMember');
  }

  async listByProject(ctx: TenantContext, projectId: string): Promise<readonly ProjectMember[]> {
    return this.runQuery(this.scoped(ctx).where('projectId', '==', projectId));
  }

  async listByUser(ctx: TenantContext, userId: string): Promise<readonly ProjectMember[]> {
    return this.runQuery(this.scoped(ctx).where('userId', '==', userId));
  }
}

export class FirestoreWorkItemRepository
  extends FirestoreTenantStore<WorkItem>
  implements WorkItemRepository
{
  constructor(db: Firestore) {
    super(db, WORK_COLLECTIONS.workItems, workItemConverter, 'workItem');
  }

  async list(ctx: TenantContext, filter: WorkItemFilter = {}): Promise<readonly WorkItem[]> {
    let query = this.scoped(ctx);

    if (filter.projectId !== undefined) query = query.where('projectId', '==', filter.projectId);
    if (filter.assigneeId !== undefined) {
      query = query.where('assigneeId', '==', filter.assigneeId);
    }

    // Firestore allows at most one `in` filter per query and caps it at 30
    // values; the status list is 10 long, so this is safe as written.
    if (filter.statuses !== undefined && filter.statuses.length > 0) {
      query = query.where('status', 'in', [...filter.statuses]);
    }

    return this.runQuery(query);
  }
}

export class FirestoreRequirementRepository
  extends FirestoreTenantStore<Requirement>
  implements RequirementRepository
{
  constructor(db: Firestore) {
    super(db, WORK_COLLECTIONS.requirements, requirementConverter, 'requirement');
  }

  async listByProject(ctx: TenantContext, projectId: string): Promise<readonly Requirement[]> {
    return this.runQuery(this.scoped(ctx).where('projectId', '==', projectId));
  }
}

export class FirestoreReleaseRepository
  extends FirestoreTenantStore<Release>
  implements ReleaseRepository
{
  constructor(db: Firestore) {
    super(db, WORK_COLLECTIONS.releases, releaseConverter, 'release');
  }

  async listByProject(ctx: TenantContext, projectId: string): Promise<readonly Release[]> {
    return this.runQuery(this.scoped(ctx).where('projectId', '==', projectId));
  }
}

export function createFirestoreWorkRepositories(
  db: Firestore = getFirestoreDb(),
): WorkRepositories {
  return {
    projects: new FirestoreProjectRepository(db),
    projectMembers: new FirestoreProjectMemberRepository(db),
    workItems: new FirestoreWorkItemRepository(db),
    requirements: new FirestoreRequirementRepository(db),
    releases: new FirestoreReleaseRepository(db),
  };
}
