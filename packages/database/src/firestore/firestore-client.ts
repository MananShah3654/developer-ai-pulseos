import { getServerApp, isEmulated, isFirestoreEmulated } from '@pulseos/auth';
import { type Firestore, getFirestore } from 'firebase-admin/firestore';

/**
 * Firestore access for server-side code.
 *
 * The Firebase Admin app itself is bootstrapped in `@pulseos/auth` — Firebase
 * is the identity provider, and this package already depends on that one, so
 * putting the bootstrap there avoids a dependency cycle.
 *
 * Server-side only: the Admin SDK bypasses Firestore security rules, so
 * reaching it from the browser would bypass authorization entirely.
 */

export { isEmulated, isFirestoreEmulated };

let firestore: Firestore | undefined;

export function getFirestoreDb(): Firestore {
  if (firestore === undefined) {
    firestore = getFirestore(getServerApp());

    try {
      firestore.settings({ ignoreUndefinedProperties: false });
    } catch (error) {
      // `getFirestore(app)` returns the Admin SDK's own instance for that
      // app, which is a real singleton — but this module's own memoization
      // is not: Next.js dev mode (Turbopack) can instantiate this file
      // separately per route chunk, so a second "first call" from another
      // chunk hits an instance `.settings()` already configured. Harmless —
      // the value is the same either way — everything except that specific,
      // known-benign error still needs to surface.
      const message = error instanceof Error ? error.message : String(error);
      if (!message.includes('Firestore has already been initialized')) throw error;
    }
  }

  return firestore;
}

/** Test hook: drops the memoized handle so a suite can point at a fresh emulator. */
export function resetFirestoreForTests(): void {
  firestore = undefined;
}

/** Firestore collection names (§14). */
export const COLLECTIONS = {
  organizations: 'organizations',
  users: 'users',
  memberships: 'memberships',
  invitations: 'invitations',

  /**
   * Not in the §14 list, and deliberately so.
   *
   * Firestore has no unique constraint. An organization slug appears in URLs,
   * so two organizations sharing one would break routing. A document keyed by
   * the slug gives the transaction something to lock: a transactional *query*
   * does not prevent a concurrent insert of a document that did not yet exist
   * when the query ran, but a document read does.
   */
  organizationSlugs: 'organizationSlugs',
} as const;

/** Work-system collections (§14). */
export const WORK_COLLECTIONS = {
  projects: 'projects',
  projectMembers: 'projectMembers',
  workItems: 'workItems',
  requirements: 'requirements',
  releases: 'releases',
} as const;

/** AI orchestration collections (§14, Milestone 5). */
export const AI_COLLECTIONS = {
  agentRuns: 'agentRuns',
  approvals: 'approvals',
  auditLog: 'auditLog',
} as const;

/** External integration collections (§14, Milestone 6). */
export const INTEGRATION_COLLECTIONS = {
  integrationAccounts: 'integrationAccounts',
  jiraProjectMappings: 'jiraProjectMappings',
  jiraIssueSnapshots: 'jiraIssueSnapshots',
} as const;

/** GitHub integration collections (§14, Milestone 7). */
export const GITHUB_COLLECTIONS = {
  githubRepositories: 'githubRepositories',
  githubEvents: 'githubEvents',
  pullRequestSnapshots: 'pullRequestSnapshots',
} as const;

/** Document upload collections (§14, Milestone 8). */
export const DOCUMENT_COLLECTIONS = {
  documents: 'documents',
  documentExtractions: 'documentExtractions',
} as const;

/** Meeting upload and commitment collections (§14, Milestone 9). */
export const MEETING_COLLECTIONS = {
  meetings: 'meetings',
  commitments: 'commitments',
} as const;

/** Rate-limit counters (§52, §55, Milestone 12) — not tenant-scoped documents, just shared counters. */
export const RATE_LIMIT_COLLECTIONS = {
  rateLimits: 'rateLimits',
} as const;

/** AI workforce definition collections (§74, Milestone 13). */
export const AGENT_COLLECTIONS = {
  agentDefinitions: 'agentDefinitions',
  skillDefinitions: 'skillDefinitions',
} as const;

/** Goal planning and delegation collections (§75, Milestone 14). */
export const GOAL_COLLECTIONS = {
  goals: 'goals',
  taskPlans: 'taskPlans',
  escalations: 'escalations',
} as const;

/** Durable agent-job runtime collection (§76, Milestone 15). */
export const AGENT_JOB_COLLECTIONS = {
  agentJobs: 'agentJobs',
  /** Lock documents keyed `${organizationId}:${idempotencyKey}` (§82, Milestone 21) — the same slug-lock pattern `organizationSlugs` uses for uniqueness, applied to job idempotency keys. */
  agentJobIdempotencyKeys: 'agentJobIdempotencyKeys',
} as const;

export const CODING_RUN_COLLECTIONS = {
  codingRuns: 'codingRuns',
} as const;

export const WORK_GRAPH_COLLECTIONS = {
  workRelations: 'workRelations',
  testRuns: 'testRuns',
  outcomes: 'outcomes',
} as const;

/** Knowledge/communication connector collections (§79, Milestone 18). */
export const KNOWLEDGE_COLLECTIONS = {
  knowledgeItems: 'knowledgeItems',
  connectorSyncStates: 'connectorSyncStates',
} as const;

/** Organization-level budget collection (§81, Milestone 20) — one document per organization. */
export const ORGANIZATION_BUDGET_COLLECTIONS = {
  organizationBudgets: 'organizationBudgets',
} as const;
