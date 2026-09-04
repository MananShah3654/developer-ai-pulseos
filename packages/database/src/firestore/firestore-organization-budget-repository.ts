import type { OrganizationBudget, TenantContext } from '@pulseos/domain';
import type { Firestore } from 'firebase-admin/firestore';

import type { OrganizationBudgetRepository } from '../repositories/organization-budget-ports';
import { getFirestoreDb, ORGANIZATION_BUDGET_COLLECTIONS } from './firestore-client';
import { organizationBudgetConverter } from './organization-budget-converters';
import { FirestoreTenantStore } from './firestore-work-repositories';

/** Firestore organization-budget repository (§81). `update` is a real upsert (`.set(..., { merge: true })`), which is all one-row-per-organization needs. */
export class FirestoreOrganizationBudgetRepository
  extends FirestoreTenantStore<OrganizationBudget>
  implements OrganizationBudgetRepository
{
  constructor(db: Firestore) {
    super(db, ORGANIZATION_BUDGET_COLLECTIONS.organizationBudgets, organizationBudgetConverter, 'organizationBudget');
  }

  async upsert(ctx: TenantContext, budget: OrganizationBudget): Promise<OrganizationBudget> {
    return this.update(ctx, budget);
  }

  async findByOrganization(ctx: TenantContext): Promise<OrganizationBudget | null> {
    return this.findById(ctx, ctx.organizationId);
  }
}

export function createFirestoreOrganizationBudgetRepository(
  db: Firestore = getFirestoreDb(),
): OrganizationBudgetRepository {
  return new FirestoreOrganizationBudgetRepository(db);
}
