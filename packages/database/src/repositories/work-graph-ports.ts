import type {
  Outcome,
  TenantContext,
  TestRun,
  WorkRelation,
  WorkRelationNodeType,
  WorkRelationType,
} from '@pulseos/domain';

/** Repository interfaces for the unified work graph (§78, Milestone 17). */

export interface WorkRelationRepository {
  create(ctx: TenantContext, relation: WorkRelation): Promise<WorkRelation>;
  findById(ctx: TenantContext, id: string): Promise<WorkRelation | null>;
  update(ctx: TenantContext, relation: WorkRelation): Promise<WorkRelation>;
  /** The dedup lookup — one currently-valid edge, if any, matching this exact source/relation/target triple. */
  findValidByTriple(
    ctx: TenantContext,
    sourceType: WorkRelationNodeType,
    sourceId: string,
    relationType: WorkRelationType,
    targetType: WorkRelationNodeType,
    targetId: string,
  ): Promise<WorkRelation | null>;
  /** Every edge (any validity) touching this node as a source — traversal's outgoing-edge query. */
  listBySource(ctx: TenantContext, sourceType: WorkRelationNodeType, sourceId: string): Promise<readonly WorkRelation[]>;
  /** Every edge (any validity) touching this node as a target — traversal's incoming-edge query. */
  listByTarget(ctx: TenantContext, targetType: WorkRelationNodeType, targetId: string): Promise<readonly WorkRelation[]>;
  listByOrganization(ctx: TenantContext): Promise<readonly WorkRelation[]>;
}

export interface TestRunRepository {
  create(ctx: TenantContext, testRun: TestRun): Promise<TestRun>;
  findById(ctx: TenantContext, id: string): Promise<TestRun | null>;
  listByWorkItem(ctx: TenantContext, workItemId: string): Promise<readonly TestRun[]>;
}

export interface OutcomeRepository {
  create(ctx: TenantContext, outcome: Outcome): Promise<Outcome>;
  findById(ctx: TenantContext, id: string): Promise<Outcome | null>;
  listByWorkItem(ctx: TenantContext, workItemId: string): Promise<readonly Outcome[]>;
}

export interface WorkGraphRepositories {
  workRelations: WorkRelationRepository;
  testRuns: TestRunRepository;
  outcomes: OutcomeRepository;
}
