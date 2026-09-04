import { authorize } from '@pulseos/auth';
import type { OrganizationBudgetRepository } from '@pulseos/database';
import { type OrganizationBudget, setOrganizationBudget, type TenantContext } from '@pulseos/domain';

import type { Clock, IdGenerator } from '../ports';

/**
 * The organization-level request budget (§81, Milestone 20) — one level
 * above `AgentDefinition.budget.maxRequestsPerDay` (§74), which the
 * durable runtime has enforced since §76. Request-count only, same
 * honest limitation as every budget check in this codebase.
 */
export interface OrganizationBudgetServiceDeps {
  readonly organizationBudgets: OrganizationBudgetRepository;
  readonly clock: Clock;
  readonly ids: IdGenerator;
}

export async function getOrganizationBudget(
  deps: OrganizationBudgetServiceDeps,
  ctx: TenantContext,
): Promise<OrganizationBudget | null> {
  authorize(ctx, 'organization.read');

  return deps.organizationBudgets.findByOrganization(ctx);
}

export async function setOrganizationBudgetForContext(
  deps: OrganizationBudgetServiceDeps,
  ctx: TenantContext,
  maxRequestsPerMonth: number | null,
): Promise<OrganizationBudget> {
  authorize(ctx, 'organization.manage');

  const existing = await deps.organizationBudgets.findByOrganization(ctx);
  const budget = setOrganizationBudget({
    id: existing?.id ?? ctx.organizationId,
    organizationId: ctx.organizationId,
    maxRequestsPerMonth,
    now: deps.clock.now(),
  });

  return deps.organizationBudgets.upsert(ctx, budget);
}
