import type { OrganizationBudget, TenantContext } from '@pulseos/domain';

/** Repository interface for the organization-level request budget (§81, Milestone 20). One row per organization. */
export interface OrganizationBudgetRepository {
  upsert(ctx: TenantContext, budget: OrganizationBudget): Promise<OrganizationBudget>;
  findByOrganization(ctx: TenantContext): Promise<OrganizationBudget | null>;
}
