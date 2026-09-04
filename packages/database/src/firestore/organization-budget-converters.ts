import type { OrganizationBudget } from '@pulseos/domain';
import { Timestamp } from 'firebase-admin/firestore';

type Doc = Record<string, unknown>;

function requireString(value: unknown, field: string): string {
  if (typeof value !== 'string') {
    throw new Error(`Expected a string for ${field}, received ${typeof value}`);
  }
  return value;
}

function toDate(value: unknown, field: string): Date {
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;

  throw new Error(`Expected a timestamp for ${field}, received ${typeof value}`);
}

export const organizationBudgetConverter = {
  toDoc(budget: OrganizationBudget): Doc {
    return {
      organizationId: budget.organizationId,
      maxRequestsPerMonth: budget.maxRequestsPerMonth,
      updatedAt: Timestamp.fromDate(budget.updatedAt),
    };
  },

  fromDoc(id: string, doc: Doc): OrganizationBudget {
    return {
      id,
      organizationId: requireString(doc['organizationId'], 'organizationBudget.organizationId'),
      maxRequestsPerMonth: typeof doc['maxRequestsPerMonth'] === 'number' ? doc['maxRequestsPerMonth'] : null,
      updatedAt: toDate(doc['updatedAt'], 'organizationBudget.updatedAt'),
    };
  },
};
