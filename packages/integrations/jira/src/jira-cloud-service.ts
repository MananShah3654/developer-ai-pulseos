import type { SecretStore } from '@pulseos/auth';
import { externalProviderError, notFoundError, rateLimitedError } from '@pulseos/shared';

import type {
  JiraCreateIssueInput,
  JiraIssue,
  JiraIssueType,
  JiraSearchInput,
  JiraService,
  JiraUpdateIssueInput,
} from './jira-service';

/**
 * Real Jira Cloud REST API v3 adapter (§26).
 *
 * Genuine implementation, not a stub — but exercised only against real Jira
 * once an organization actually connects one; this environment has no live
 * Jira instance or OAuth app to verify it against, the same "real code,
 * unverified live" situation the README already documents for the Firestore
 * integration tests. `getJiraService` never chooses this class unless a real
 * connection exists (§53, §52: the access token never enters a prompt or a
 * log line — only this adapter ever sees it, for the duration of one call).
 */

export interface JiraCloudServiceConfig {
  readonly baseUrl: string;
  readonly cloudId: string | null;
  /** SecretStore ref, never a raw token (§53). */
  readonly accessTokenRef: string;
}

interface JiraApiIssue {
  readonly id: string;
  readonly key: string;
  readonly fields: {
    readonly project?: { readonly key?: string };
    readonly issuetype?: { readonly name?: string };
    readonly summary?: string;
    readonly description?: unknown;
    readonly status?: { readonly name?: string };
    readonly assignee?: { readonly accountId?: string } | null;
    readonly updated?: string;
  };
}

/** Atlassian Document Format is a rich-text tree; V1 only needs the plain text back out of it. */
function adfToPlainText(node: unknown): string | null {
  if (node === null || node === undefined) return null;
  if (typeof node === 'string') return node;

  if (typeof node === 'object') {
    const record = node as { type?: string; text?: string; content?: unknown[] };

    if (record.type === 'text' && typeof record.text === 'string') return record.text;

    if (Array.isArray(record.content)) {
      return record.content
        .map((child) => adfToPlainText(child))
        .filter((text): text is string => text !== null && text.length > 0)
        .join('\n');
    }
  }

  return null;
}

function plainTextToAdf(text: string): unknown {
  return {
    type: 'doc',
    version: 1,
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
  };
}

export class JiraCloudService implements JiraService {
  constructor(
    private readonly secretStore: SecretStore,
    private readonly config: JiraCloudServiceConfig,
  ) {}

  private apiBase(): string {
    return this.config.cloudId === null
      ? `${this.config.baseUrl.replace(/\/$/, '')}/rest/api/3`
      : `https://api.atlassian.com/ex/jira/${this.config.cloudId}/rest/api/3`;
  }

  private browseUrl(key: string): string {
    return `${this.config.baseUrl.replace(/\/$/, '')}/browse/${key}`;
  }

  private async request(
    path: string,
    init: RequestInit = {},
    { retryOnServerError = false }: { retryOnServerError?: boolean } = {},
  ): Promise<unknown> {
    const token = await this.secretStore.get(this.config.accessTokenRef);

    const doFetch = () =>
      fetch(`${this.apiBase()}${path}`, {
        ...init,
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
          'Content-Type': 'application/json',
          ...init.headers,
        },
      });

    let response = await doFetch();

    // Retries are only safe for the read this method was already asked to
    // retry (§26, §50) — never blindly retried for a create/update, which
    // could duplicate a write if the first attempt actually succeeded.
    if (retryOnServerError && response.status >= 500) {
      response = await doFetch();
    }

    if (response.status === 404) {
      throw notFoundError(`Jira returned 404 for ${path}`, {
        code: 'jira.not_found',
        details: { path },
      });
    }

    if (response.status === 429) {
      throw rateLimitedError('Jira rate limit exceeded', {
        code: 'jira.rate_limited',
        details: { path, retryAfter: response.headers.get('Retry-After') },
      });
    }

    if (!response.ok) {
      const body = await response.text().catch(() => '');

      throw externalProviderError(`Jira request failed: ${response.status} ${path}`, {
        code: 'jira.request_failed',
        details: { path, status: response.status, body: body.slice(0, 500) },
      });
    }

    if (response.status === 204) return null;

    return response.json();
  }

  private toJiraIssue(raw: JiraApiIssue): JiraIssue {
    return {
      id: raw.id,
      key: raw.key,
      projectKey: raw.fields.project?.key ?? '',
      issueType: (raw.fields.issuetype?.name ?? 'Task') as JiraIssueType,
      summary: raw.fields.summary ?? '',
      description: adfToPlainText(raw.fields.description),
      status: raw.fields.status?.name ?? 'Unknown',
      assigneeAccountId: raw.fields.assignee?.accountId ?? null,
      url: this.browseUrl(raw.key),
      updatedAt: raw.fields.updated === undefined ? new Date() : new Date(raw.fields.updated),
    };
  }

  async searchIssues(query: JiraSearchInput): Promise<readonly JiraIssue[]> {
    const jqlParts = [`project = "${query.projectKey}"`];
    if (query.text !== undefined && query.text.trim().length > 0) {
      jqlParts.push(`text ~ "${query.text.replaceAll('"', '\\"')}"`);
    }

    const result = (await this.request(
      '/search/jql',
      {
        method: 'POST',
        body: JSON.stringify({
          jql: jqlParts.join(' AND '),
          maxResults: query.maxResults ?? 20,
          fields: [
            'project',
            'issuetype',
            'summary',
            'description',
            'status',
            'assignee',
            'updated',
          ],
        }),
      },
      { retryOnServerError: true },
    )) as { issues?: JiraApiIssue[] };

    return (result.issues ?? []).map((issue) => this.toJiraIssue(issue));
  }

  async getIssue(key: string): Promise<JiraIssue> {
    const raw = (await this.request(
      `/issue/${encodeURIComponent(key)}`,
      { method: 'GET' },
      { retryOnServerError: true },
    )) as JiraApiIssue;

    return this.toJiraIssue(raw);
  }

  async createIssue(input: JiraCreateIssueInput): Promise<JiraIssue> {
    const created = (await this.request('/issue', {
      method: 'POST',
      body: JSON.stringify({
        fields: {
          project: { key: input.projectKey },
          issuetype: { name: input.issueType },
          summary: input.summary,
          ...(input.description ? { description: plainTextToAdf(input.description) } : {}),
        },
      }),
    })) as { id: string; key: string };

    return this.getIssue(created.key);
  }

  async updateIssue(key: string, input: JiraUpdateIssueInput): Promise<JiraIssue> {
    await this.request(`/issue/${encodeURIComponent(key)}`, {
      method: 'PUT',
      body: JSON.stringify({
        fields: {
          ...(input.summary === undefined ? {} : { summary: input.summary }),
          ...(input.description === undefined
            ? {}
            : {
                description: input.description === null ? null : plainTextToAdf(input.description),
              }),
        },
      }),
    });

    return this.getIssue(key);
  }

  async assignIssue(key: string, accountId: string | null): Promise<void> {
    await this.request(`/issue/${encodeURIComponent(key)}/assignee`, {
      method: 'PUT',
      body: JSON.stringify({ accountId }),
    });
  }

  async addComment(key: string, body: string): Promise<void> {
    await this.request(`/issue/${encodeURIComponent(key)}/comment`, {
      method: 'POST',
      body: JSON.stringify({ body: plainTextToAdf(body) }),
    });
  }

  async transitionIssue(key: string, transitionId: string): Promise<void> {
    await this.request(`/issue/${encodeURIComponent(key)}/transitions`, {
      method: 'POST',
      body: JSON.stringify({ transition: { id: transitionId } }),
    });
  }
}
