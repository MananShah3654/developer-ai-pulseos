import { externalProviderError, rateLimitedError } from '@pulseos/shared';

import type { ConfluenceService, ConfluencePageInfo, ListPagesResult } from './confluence-service';

/**
 * The real Confluence Cloud REST adapter (§79) — genuine implementation,
 * unverified live: no Confluence site is configured in this environment
 * (`.env.example`), same category as `JiraCloudService`/`GitHubAppService`.
 * Confluence Cloud's own auth is HTTP Basic with an email + API token,
 * not OAuth-only — real and simple enough not to need a token-exchange
 * dance like GitHub's App auth.
 */

export interface ConfluenceCloudServiceConfig {
  readonly baseUrl: string; // e.g. https://acme.atlassian.net
  readonly email: string;
  readonly apiToken: string;
}

interface ApiPage {
  readonly id: string;
  readonly title: string;
  readonly spaceId: string;
  readonly _links: { readonly webui: string };
  readonly version: { readonly createdAt: string; readonly authorId: string | null };
  readonly body?: { readonly excerpt?: { readonly value: string } };
}

export class ConfluenceCloudService implements ConfluenceService {
  constructor(private readonly config: ConfluenceCloudServiceConfig) {}

  private authHeader(): string {
    const token = Buffer.from(`${this.config.email}:${this.config.apiToken}`).toString('base64');
    return `Basic ${token}`;
  }

  async listPages(spaceKey: string, cursor?: string | null): Promise<ListPagesResult> {
    const url = new URL(`${this.config.baseUrl}/wiki/api/v2/pages`);
    url.searchParams.set('space-id', spaceKey);
    url.searchParams.set('body-format', 'view');
    if (cursor !== null && cursor !== undefined) url.searchParams.set('cursor', cursor);

    const response = await fetch(url.toString(), {
      headers: { Authorization: this.authHeader(), Accept: 'application/json' },
    });

    if (response.status === 429) {
      throw rateLimitedError('Confluence API rate limit exceeded', {
        code: 'confluence.rate_limited',
        details: { retryAfter: response.headers.get('retry-after') },
      });
    }

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw externalProviderError(`Confluence request failed: ${response.status}`, {
        code: 'confluence.request_failed',
        details: { status: response.status, body: detail.slice(0, 500) },
      });
    }

    const json = (await response.json()) as {
      results: ApiPage[];
      _links: { next?: string };
    };

    const pages: ConfluencePageInfo[] = json.results.map((page) => ({
      id: page.id,
      spaceKey,
      title: page.title,
      url: `${this.config.baseUrl}${page._links.webui}`,
      excerpt: page.body?.excerpt?.value ?? '',
      authorName: page.version.authorId,
      updatedAt: new Date(page.version.createdAt),
    }));

    const nextCursor = json._links.next !== undefined ? new URL(json._links.next, this.config.baseUrl).searchParams.get('cursor') : null;

    return { pages, nextCursor };
  }
}
