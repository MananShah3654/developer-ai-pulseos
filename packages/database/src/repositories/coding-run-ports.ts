import type { CodingRun, CodingRunStatus, TenantContext } from '@pulseos/domain';

/** Repository interface for Developer Agent coding runs (§77, Milestone 16). */
export interface CodingRunRepository {
  create(ctx: TenantContext, run: CodingRun): Promise<CodingRun>;
  findById(ctx: TenantContext, id: string): Promise<CodingRun | null>;
  update(ctx: TenantContext, run: CodingRun): Promise<CodingRun>;
  listByOrganization(ctx: TenantContext, status?: CodingRunStatus): Promise<readonly CodingRun[]>;
  listByWorkItem(ctx: TenantContext, workItemId: string): Promise<readonly CodingRun[]>;
}

export interface CodingRunRepositories {
  codingRuns: CodingRunRepository;
}
