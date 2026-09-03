/**
 * Provider-independent Confluence interface (§79, Milestone 18) — the
 * first knowledge connector. Read-only: nothing in this milestone writes
 * to Confluence.
 */

export interface ConfluencePageInfo {
  readonly id: string;
  readonly spaceKey: string;
  readonly title: string;
  readonly url: string;
  readonly excerpt: string;
  readonly authorName: string | null;
  readonly updatedAt: Date;
}

export interface ListPagesResult {
  readonly pages: readonly ConfluencePageInfo[];
  readonly nextCursor: string | null;
}

export interface ConfluenceService {
  listPages(spaceKey: string, cursor?: string | null): Promise<ListPagesResult>;
}
