/**
 * `TestRun` (§78, Milestone 17) — a real QA verdict, recorded the moment a
 * `WorkItem` actually leaves `TESTING` for `DONE` or `FAILED` (§11's
 * transition table). Previously that moment produced only a status
 * change; this is the small, queryable piece of evidence the unified work
 * graph's "what evidence proves completion" traversal needs.
 */

export const TEST_RUN_RESULTS = ['PASSED', 'FAILED'] as const;
export type TestRunResult = (typeof TEST_RUN_RESULTS)[number];

export interface TestRun {
  readonly id: string;
  readonly organizationId: string;
  readonly workItemId: string;
  readonly result: TestRunResult;
  readonly notes: string | null;
  readonly testedByUserId: string;
  readonly occurredAt: Date;
}

export interface CreateTestRunInput {
  id: string;
  organizationId: string;
  workItemId: string;
  result: TestRunResult;
  notes?: string | null;
  testedByUserId: string;
  now: Date;
}

export function createTestRun({
  id,
  organizationId,
  workItemId,
  result,
  notes = null,
  testedByUserId,
  now,
}: CreateTestRunInput): TestRun {
  return { id, organizationId, workItemId, result, notes, testedByUserId, occurredAt: now };
}
