import { randomUUID } from 'node:crypto';

export interface IdGenerator {
  next(prefix: string): string;
}

/**
 * Prefixed UUIDs: `org_1f2c…`.
 *
 * The prefix makes an id self-describing in logs and in the Firestore console,
 * which matters when debugging a tenancy problem — a bare UUID gives no clue
 * which collection it belongs to.
 */
export const uuidIdGenerator: IdGenerator = {
  next: (prefix: string) => `${prefix}_${randomUUID().replaceAll('-', '')}`,
};

/** Deterministic generator for tests. */
export function sequentialIdGenerator(): IdGenerator {
  const counters = new Map<string, number>();

  return {
    next(prefix: string) {
      const next = (counters.get(prefix) ?? 0) + 1;
      counters.set(prefix, next);
      return `${prefix}_${next}`;
    },
  };
}
