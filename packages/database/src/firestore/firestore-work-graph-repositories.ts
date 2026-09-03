import type {
  Outcome,
  TenantContext,
  TestRun,
  WorkRelation,
  WorkRelationNodeType,
  WorkRelationType,
} from '@pulseos/domain';
import type { Firestore } from 'firebase-admin/firestore';

import type {
  OutcomeRepository,
  TestRunRepository,
  WorkGraphRepositories,
  WorkRelationRepository,
} from '../repositories/work-graph-ports';
import { getFirestoreDb, WORK_GRAPH_COLLECTIONS } from './firestore-client';
import { FirestoreTenantStore } from './firestore-work-repositories';
import { outcomeConverter, testRunConverter, workRelationConverter } from './work-graph-converters';

/** Firestore unified-work-graph repositories (§78). Same isolation guarantees as `firestore-goal-repositories.ts`. */

export class FirestoreWorkRelationRepository
  extends FirestoreTenantStore<WorkRelation>
  implements WorkRelationRepository
{
  constructor(db: Firestore) {
    super(db, WORK_GRAPH_COLLECTIONS.workRelations, workRelationConverter, 'workRelation');
  }

  async findValidByTriple(
    ctx: TenantContext,
    sourceType: WorkRelationNodeType,
    sourceId: string,
    relationType: WorkRelationType,
    targetType: WorkRelationNodeType,
    targetId: string,
  ): Promise<WorkRelation | null> {
    const [relation] = await this.runQuery(
      this.scoped(ctx)
        .where('sourceType', '==', sourceType)
        .where('sourceId', '==', sourceId)
        .where('relationType', '==', relationType)
        .where('targetType', '==', targetType)
        .where('targetId', '==', targetId)
        .where('validTo', '==', null)
        .limit(1),
    );
    return relation ?? null;
  }

  async listBySource(
    ctx: TenantContext,
    sourceType: WorkRelationNodeType,
    sourceId: string,
  ): Promise<readonly WorkRelation[]> {
    return this.runQuery(
      this.scoped(ctx).where('sourceType', '==', sourceType).where('sourceId', '==', sourceId),
    );
  }

  async listByTarget(
    ctx: TenantContext,
    targetType: WorkRelationNodeType,
    targetId: string,
  ): Promise<readonly WorkRelation[]> {
    return this.runQuery(
      this.scoped(ctx).where('targetType', '==', targetType).where('targetId', '==', targetId),
    );
  }

  async listByOrganization(ctx: TenantContext): Promise<readonly WorkRelation[]> {
    return this.runQuery(this.scoped(ctx));
  }
}

export class FirestoreTestRunRepository extends FirestoreTenantStore<TestRun> implements TestRunRepository {
  constructor(db: Firestore) {
    super(db, WORK_GRAPH_COLLECTIONS.testRuns, testRunConverter, 'testRun');
  }

  async listByWorkItem(ctx: TenantContext, workItemId: string): Promise<readonly TestRun[]> {
    return this.runQuery(
      this.scoped(ctx).where('workItemId', '==', workItemId).orderBy('occurredAt', 'desc'),
    );
  }
}

export class FirestoreOutcomeRepository extends FirestoreTenantStore<Outcome> implements OutcomeRepository {
  constructor(db: Firestore) {
    super(db, WORK_GRAPH_COLLECTIONS.outcomes, outcomeConverter, 'outcome');
  }

  async listByWorkItem(ctx: TenantContext, workItemId: string): Promise<readonly Outcome[]> {
    return this.runQuery(
      this.scoped(ctx).where('workItemId', '==', workItemId).orderBy('measuredAt', 'desc'),
    );
  }
}

export function createFirestoreWorkGraphRepositories(
  db: Firestore = getFirestoreDb(),
): WorkGraphRepositories {
  return {
    workRelations: new FirestoreWorkRelationRepository(db),
    testRuns: new FirestoreTestRunRepository(db),
    outcomes: new FirestoreOutcomeRepository(db),
  };
}
