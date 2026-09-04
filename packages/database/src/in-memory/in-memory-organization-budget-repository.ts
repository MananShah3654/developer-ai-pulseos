import type { OrganizationBudget, TenantContext } from '@pulseos/domain';

import type { OrganizationBudgetRepository } from '../repositories/organization-budget-ports';
import { InMemoryTenantStore } from './in-memory-work-repositories';

/** In-memory organization-budget repository (§81). TEST AND LOCAL DEVELOPMENT ONLY. `update` already has upsert semantics — it blind-writes regardless of prior existence, which is exactly what one-row-per-organization needs. */
export class InMemoryOrganizationBudgetRepository
  extends InMemoryTenantStore<OrganizationBudget>
  implements OrganizationBudgetRepository
{
  constructor() {
    super('organizationBudget');
  }

  async upsert(ctx: TenantContext, budget: OrganizationBudget): Promise<OrganizationBudget> {
    return this.update(ctx, budget);
  }

  async findByOrganization(ctx: TenantContext): Promise<OrganizationBudget | null> {
    return this.all(ctx)[0] ?? null;
  }
}
