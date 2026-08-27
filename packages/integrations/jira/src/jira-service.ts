/**
 * Provider-independent Jira interface (§26).
 *
 * The LLM never receives raw HTTP access (§21, §52) — it only ever calls
 * these typed methods, through the tool wrappers in `@pulseos/ai`. There is
 * deliberately no `deleteIssue`: delete is forbidden entirely by the Action
 * Policy Engine (§22), and the strongest way to enforce "never" is to not
 * expose the capability at all.
 *
 * One deviation from §26's illustrative TypeScript: methods here take no
 * `TenantContext`. A `JiraService` is constructed per connected
 * `IntegrationAccount` (`getJiraService`) — the org's Jira connection is
 * already bound at construction, so threading `ctx` through every call would
 * duplicate what the instance already encodes, the same reasoning
 * `work-item.ts` documents for its own deviations from illustrative code.
 */

export const JIRA_ISSUE_TYPES = ['Task', 'Bug', 'Story', 'Epic'] as const;
export type JiraIssueType = (typeof JIRA_ISSUE_TYPES)[number];

export interface JiraIssue {
  readonly id: string;
  readonly key: string;
  readonly projectKey: string;
  readonly issueType: JiraIssueType;
  readonly summary: string;
  readonly description: string | null;
  readonly status: string;
  readonly assigneeAccountId: string | null;
  readonly url: string;
  readonly updatedAt: Date;
}

export interface JiraSearchInput {
  readonly projectKey: string;
  readonly text?: string;
  readonly maxResults?: number;
}

export interface JiraCreateIssueInput {
  readonly projectKey: string;
  readonly issueType: JiraIssueType;
  readonly summary: string;
  readonly description?: string | null;
}

export interface JiraUpdateIssueInput {
  readonly summary?: string;
  readonly description?: string | null;
}

export interface JiraService {
  searchIssues(query: JiraSearchInput): Promise<readonly JiraIssue[]>;
  getIssue(key: string): Promise<JiraIssue>;
  createIssue(input: JiraCreateIssueInput): Promise<JiraIssue>;
  updateIssue(key: string, input: JiraUpdateIssueInput): Promise<JiraIssue>;
  assignIssue(key: string, accountId: string | null): Promise<void>;
  addComment(key: string, body: string): Promise<void>;
  transitionIssue(key: string, transitionId: string): Promise<void>;
}
