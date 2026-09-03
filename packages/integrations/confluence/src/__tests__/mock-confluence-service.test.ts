import { describe, expect, it } from 'vitest';

import { MockConfluenceService } from '../mock-confluence-service';

/**
 * MILESTONE 18 REQUIRED TEST: contract behavior every connector adapter
 * shares — pagination via cursor, and an empty/unknown scope returning
 * cleanly rather than throwing (§79).
 */
describe('MockConfluenceService (contract)', () => {
  it('returns an empty page, nextCursor null, for an unknown space', async () => {
    const service = new MockConfluenceService();
    const result = await service.listPages('UNKNOWN');
    expect(result.pages).toEqual([]);
    expect(result.nextCursor).toBeNull();
  });

  it('paginates via cursor — a real cursor round-trip, not a single fixed page', async () => {
    const service = new MockConfluenceService(2);
    for (let i = 0; i < 5; i += 1) {
      service.seedPage({
        id: `page_${i}`,
        spaceKey: 'DEMO',
        title: `Page ${i}`,
        url: `https://example.atlassian.net/wiki/page_${i}`,
        excerpt: 'Some content.',
        authorName: 'Alex',
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      });
    }

    const first = await service.listPages('DEMO');
    expect(first.pages).toHaveLength(2);
    expect(first.nextCursor).not.toBeNull();

    const second = await service.listPages('DEMO', first.nextCursor);
    expect(second.pages).toHaveLength(2);
    expect(second.nextCursor).not.toBeNull();

    const third = await service.listPages('DEMO', second.nextCursor);
    expect(third.pages).toHaveLength(1);
    expect(third.nextCursor).toBeNull();

    const allIds = [...first.pages, ...second.pages, ...third.pages].map((p) => p.id);
    expect(new Set(allIds).size).toBe(5); // no duplicate/skipped pages across the walk
  });
});
