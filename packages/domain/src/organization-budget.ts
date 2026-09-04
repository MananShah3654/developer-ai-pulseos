/**
 * `OrganizationBudget` (§81, Milestone 20) — a real, hard-stop, monthly
 * request-count cap for the organization as a whole, one level up from
 * `AgentDefinition.budget.maxRequestsPerDay` (§74), which the durable
 * runtime has enforced since §76. Request-count only, not cost-based —
 * every budget check in this codebase carries the same honest limitation
 * since Milestone 12 found the underlying `generateStructured`
 * token-usage gap (§54).
 */

export interface OrganizationBudget {
  readonly id: string;
  readonly organizationId: string;
  readonly maxRequestsPerMonth: number | null;
  readonly updatedAt: Date;
}

export interface SetOrganizationBudgetInput {
  id: string;
  organizationId: string;
  maxRequestsPerMonth: number | null;
  now: Date;
}

export function setOrganizationBudget({
  id,
  organizationId,
  maxRequestsPerMonth,
  now,
}: SetOrganizationBudgetInput): OrganizationBudget {
  return { id, organizationId, maxRequestsPerMonth, updatedAt: now };
}

/** No budget configured means no cap — the same "null = unlimited" convention `AgentBudget` already uses. */
export function isOrganizationBudgetExceeded(
  budget: OrganizationBudget | null,
  requestsThisMonth: number,
): boolean {
  if (budget === null || budget.maxRequestsPerMonth === null) return false;
  return requestsThisMonth >= budget.maxRequestsPerMonth;
}
