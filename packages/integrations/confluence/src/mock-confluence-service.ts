import type { ConfluencePageInfo, ConfluenceService, ListPagesResult } from './confluence-service';

/**
 * The labelled mock Confluence adapter (§79) — used automatically when no
 * real Confluence site is configured, same `.env.example` pattern as
 * every mock adapter since Milestone 6. Real working code: paginates a
 * seeded set exactly like the real API would (cursor = page index).
 */
export class MockConfluenceService implements ConfluenceService {
  private readonly pagesBySpace = new Map<string, ConfluencePageInfo[]>();
  private readonly pageSize: number;

  constructor(pageSize = 25) {
    this.pageSize = pageSize;
  }

  seedPage(page: ConfluencePageInfo): void {
    const existing = this.pagesBySpace.get(page.spaceKey) ?? [];
    this.pagesBySpace.set(page.spaceKey, [...existing, page]);
  }

  async listPages(spaceKey: string, cursor?: string | null): Promise<ListPagesResult> {
    const all = this.pagesBySpace.get(spaceKey) ?? [];
    const start = cursor === null || cursor === undefined ? 0 : Number(cursor);
    const slice = all.slice(start, start + this.pageSize);
    const nextStart = start + this.pageSize;

    return {
      pages: slice,
      nextCursor: nextStart < all.length ? String(nextStart) : null,
    };
  }
}
