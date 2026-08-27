import { assertNonEmptyString } from './validation';

/**
 * `JiraProjectMapping` and `JiraIssueSnapshot` (§10, §26).
 *
 * A `WorkItem` already carries `externalLinks` pointing at a Jira issue key
 * (Milestone 2), but that link alone doesn't say what Jira last reported for
 * that issue — `JiraIssueSnapshot` is the last-synced cache, kept separate so
 * "what does PulseOS think Jira says" survives even if Jira is briefly
 * unreachable. Per §11, neither is ever the source of truth for the work
 * itself; the `WorkItem` is.
 */

export interface JiraProjectMapping {
  readonly id: string;
  readonly organizationId: string;
  readonly projectId: string;
  readonly jiraProjectKey: string;
  readonly integrationAccountId: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface CreateJiraProjectMappingInput {
  id: string;
  organizationId: string;
  projectId: string;
  jiraProjectKey: string;
  integrationAccountId: string;
  now: Date;
}

export function createJiraProjectMapping({
  id,
  organizationId,
  projectId,
  jiraProjectKey,
  integrationAccountId,
  now,
}: CreateJiraProjectMappingInput): JiraProjectMapping {
  return {
    id,
    organizationId,
    projectId,
    jiraProjectKey: assertNonEmptyString(jiraProjectKey.toUpperCase(), 'Jira project key', {
      min: 1,
      max: 10,
    }),
    integrationAccountId,
    createdAt: now,
    updatedAt: now,
  };
}

export interface JiraIssueSnapshot {
  readonly id: string;
  readonly organizationId: string;
  readonly workItemId: string;
  readonly jiraIssueId: string;
  readonly jiraKey: string;
  readonly summary: string;
  readonly status: string;
  readonly url: string | null;
  readonly lastSyncedAt: Date;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface CreateJiraIssueSnapshotInput {
  id: string;
  organizationId: string;
  workItemId: string;
  jiraIssueId: string;
  jiraKey: string;
  summary: string;
  status: string;
  url?: string | null;
  now: Date;
}

export function createJiraIssueSnapshot({
  id,
  organizationId,
  workItemId,
  jiraIssueId,
  jiraKey,
  summary,
  status,
  url = null,
  now,
}: CreateJiraIssueSnapshotInput): JiraIssueSnapshot {
  return {
    id,
    organizationId,
    workItemId,
    jiraIssueId,
    jiraKey,
    summary,
    status,
    url,
    lastSyncedAt: now,
    createdAt: now,
    updatedAt: now,
  };
}

export function refreshJiraIssueSnapshot(
  snapshot: JiraIssueSnapshot,
  update: { summary: string; status: string; url?: string | null },
  now: Date,
): JiraIssueSnapshot {
  return {
    ...snapshot,
    summary: update.summary,
    status: update.status,
    url: update.url ?? snapshot.url,
    lastSyncedAt: now,
    updatedAt: now,
  };
}
