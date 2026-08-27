import { conflictError, notFoundError } from '@pulseos/shared';

import type {
  JiraCreateIssueInput,
  JiraIssue,
  JiraSearchInput,
  JiraService,
  JiraUpdateIssueInput,
} from './jira-service';

/**
 * The labelled mock Jira adapter (`.env.example`: "leave blank to run the
 * labelled mock adapter instead").
 *
 * Used automatically when no real Jira OAuth credentials are configured —
 * never silently substituted for a real connection (AGENT_PROTOCOL.md). Every
 * issue it creates carries a `DEMO-` key so it can never be mistaken for a
 * real Jira issue in a screenshot, matching the `[demo]` convention already
 * used for seeded work items (§59).
 *
 * State lives only in memory for the lifetime of one instance — restarting
 * the server resets it, same as `InMemoryTenantStore`.
 */
export class MockJiraService implements JiraService {
  private readonly issues = new Map<string, JiraIssue>();
  private nextNumber = 1;

  constructor(private readonly projectKey: string = 'DEMO') {}

  async searchIssues(query: JiraSearchInput): Promise<readonly JiraIssue[]> {
    const text = query.text?.toLowerCase();

    return [...this.issues.values()]
      .filter((issue) => issue.projectKey === query.projectKey)
      .filter(
        (issue) =>
          text === undefined ||
          issue.summary.toLowerCase().includes(text) ||
          (issue.description ?? '').toLowerCase().includes(text),
      )
      .slice(0, query.maxResults ?? 20);
  }

  async getIssue(key: string): Promise<JiraIssue> {
    const issue = this.issues.get(key);

    if (issue === undefined) {
      throw notFoundError(`No mock Jira issue ${key}`, {
        code: 'jira.issue_not_found',
        details: { key },
      });
    }

    return issue;
  }

  async createIssue(input: JiraCreateIssueInput): Promise<JiraIssue> {
    const key = `${this.projectKey}-${this.nextNumber}`;
    this.nextNumber += 1;

    const issue: JiraIssue = {
      id: key,
      key,
      projectKey: input.projectKey,
      issueType: input.issueType,
      summary: input.summary,
      description: input.description ?? null,
      status: 'To Do',
      assigneeAccountId: null,
      url: `https://mock-jira.local/browse/${key}`,
      updatedAt: new Date(),
    };

    this.issues.set(key, issue);
    return issue;
  }

  async updateIssue(key: string, input: JiraUpdateIssueInput): Promise<JiraIssue> {
    const issue = await this.getIssue(key);

    const updated: JiraIssue = {
      ...issue,
      summary: input.summary ?? issue.summary,
      description: input.description === undefined ? issue.description : input.description,
      updatedAt: new Date(),
    };

    this.issues.set(key, updated);
    return updated;
  }

  async assignIssue(key: string, accountId: string | null): Promise<void> {
    const issue = await this.getIssue(key);
    this.issues.set(key, { ...issue, assigneeAccountId: accountId, updatedAt: new Date() });
  }

  async addComment(key: string): Promise<void> {
    // No comment thread is modeled in the mock; the call succeeding at all
    // (issue must exist) is what integration tests actually need.
    await this.getIssue(key);
  }

  async transitionIssue(key: string, transitionId: string): Promise<void> {
    const issue = await this.getIssue(key);
    const status = MOCK_TRANSITIONS[transitionId];

    if (status === undefined) {
      throw conflictError(`Unknown mock Jira transition ${transitionId}`, {
        code: 'jira.transition_invalid',
        details: { key, transitionId },
      });
    }

    this.issues.set(key, { ...issue, status, updatedAt: new Date() });
  }
}

/** A small fixed set, enough to exercise the transition tool without a real Jira workflow. */
const MOCK_TRANSITIONS: Record<string, string> = {
  '11': 'In Progress',
  '21': 'Done',
  '31': 'To Do',
};
