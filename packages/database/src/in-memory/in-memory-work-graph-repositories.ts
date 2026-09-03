import {
  isWorkRelationValid,
  type Outcome,
  type TenantContext,
  type TestRun,
  type WorkRelation,
  type WorkRelationNodeType,
  type WorkRelationType,
} from '@pulseos/domain';

import type {
  OutcomeRepository,
  TestRunRepository,
  WorkGraphRepositories,
  WorkRelationRepository,
} from '../repositories/work-graph-ports';
import { InMemoryTenantStore } from './in-memory-work-repositories';

/** In-memory unified-work-graph repositories (§78). TEST AND LOCAL DEVELOPMENT ONLY. */

export class InMemoryWorkRelationRepository
  extends InMemoryTenantStore<WorkRelation>
  implements WorkRelationRepository
{
  constructor() {
    super('workRelation');
  }

  async findValidByTriple(
    ctx: TenantContext,
    sourceType: WorkRelationNodeType,
    sourceId: string,
    relationType: WorkRelationType,
    targetType: WorkRelationNodeType,
    targetId: string,
  ): Promise<WorkRelation | null> {
    const now = new Date();
    return (
      this.all(ctx).find(
        (relation) =>
          relation.sourceType === sourceType &&
          relation.sourceId === sourceId &&
          relation.relationType === relationType &&
          relation.targetType === targetType &&
          relation.targetId === targetId &&
          isWorkRelationValid(relation, now),
      ) ?? null
    );
  }

  async listBySource(
    ctx: TenantContext,
    sourceType: WorkRelationNodeType,
    sourceId: string,
  ): Promise<readonly WorkRelation[]> {
    return this.all(ctx).filter(
      (relation) => relation.sourceType === sourceType && relation.sourceId === sourceId,
    );
  }

  async listByTarget(
    ctx: TenantContext,
    targetType: WorkRelationNodeType,
    targetId: string,
  ): Promise<readonly WorkRelation[]> {
    return this.all(ctx).filter(
      (relation) => relation.targetType === targetType && relation.targetId === targetId,
    );
  }

  async listByOrganization(ctx: TenantContext): Promise<readonly WorkRelation[]> {
    return this.all(ctx);
  }
}

export class InMemoryTestRunRepository extends InMemoryTenantStore<TestRun> implements TestRunRepository {
  constructor() {
    super('testRun');
  }

  async listByWorkItem(ctx: TenantContext, workItemId: string): Promise<readonly TestRun[]> {
    return this.all(ctx)
      .filter((run) => run.workItemId === workItemId)
      .sort((left, right) => right.occurredAt.getTime() - left.occurredAt.getTime());
  }
}

export class InMemoryOutcomeRepository extends InMemoryTenantStore<Outcome> implements OutcomeRepository {
  constructor() {
    super('outcome');
  }

  async listByWorkItem(ctx: TenantContext, workItemId: string): Promise<readonly Outcome[]> {
    return this.all(ctx)
      .filter((outcome) => outcome.workItemId === workItemId)
      .sort((left, right) => right.measuredAt.getTime() - left.measuredAt.getTime());
  }
}

export function createInMemoryWorkGraphRepositories(): WorkGraphRepositories {
  return {
    workRelations: new InMemoryWorkRelationRepository(),
    testRuns: new InMemoryTestRunRepository(),
    outcomes: new InMemoryOutcomeRepository(),
  };
}
