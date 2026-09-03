import type { CodingRun, CodingRunStatus, TenantContext } from '@pulseos/domain';

import type { CodingRunRepositories, CodingRunRepository } from '../repositories/coding-run-ports';
import { InMemoryTenantStore } from './in-memory-work-repositories';

/** In-memory coding-run repository (§77). TEST AND LOCAL DEVELOPMENT ONLY. */
export class InMemoryCodingRunRepository
  extends InMemoryTenantStore<CodingRun>
  implements CodingRunRepository
{
  constructor() {
    super('codingRun');
  }

  async listByOrganization(ctx: TenantContext, status?: CodingRunStatus): Promise<readonly CodingRun[]> {
    return this.all(ctx)
      .filter((run) => status === undefined || run.status === status)
      .sort((left, right) => right.updatedAt.getTime() - left.updatedAt.getTime());
  }

  async listByWorkItem(ctx: TenantContext, workItemId: string): Promise<readonly CodingRun[]> {
    return this.all(ctx)
      .filter((run) => run.workItemId === workItemId)
      .sort((left, right) => right.updatedAt.getTime() - left.updatedAt.getTime());
  }
}

export function createInMemoryCodingRunRepositories(): CodingRunRepositories {
  return { codingRuns: new InMemoryCodingRunRepository() };
}
