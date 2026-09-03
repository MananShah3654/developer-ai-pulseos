import { describe, expect, it } from 'vitest';

import { MockSlackService } from '../mock-slack-service';

/**
 * MILESTONE 18 REQUIRED TEST: the same contract shape
 * `mock-confluence-service.test.ts` verifies — pagination via cursor, an
 * empty scope returning cleanly — plus the revoked-token scenario only a
 * communication connector's mock needs to simulate (§79).
 */
describe('MockSlackService (contract)', () => {
  it('returns an empty page, nextCursor null, for an unknown channel', async () => {
    const service = new MockSlackService();
    const result = await service.listMessages('C_UNKNOWN');
    expect(result.messages).toEqual([]);
    expect(result.nextCursor).toBeNull();
  });

  it('paginates via cursor — a real cursor round-trip, not a single fixed page', async () => {
    const service = new MockSlackService(2);
    for (let i = 0; i < 5; i += 1) {
      service.seedMessage({
        ts: `${1700000000 + i}.000001`,
        channelId: 'C1',
        channelName: 'eng',
        authorName: 'alex',
        text: `Message ${i}`,
        permalink: null,
        postedAt: new Date('2026-01-01T00:00:00.000Z'),
      });
    }

    const first = await service.listMessages('C1');
    expect(first.messages).toHaveLength(2);
    expect(first.nextCursor).not.toBeNull();

    const second = await service.listMessages('C1', first.nextCursor);
    expect(second.messages).toHaveLength(2);

    const third = await service.listMessages('C1', second.nextCursor);
    expect(third.messages).toHaveLength(1);
    expect(third.nextCursor).toBeNull();
  });

  it('fails every call after the token is revoked, same shape a real revoked Slack token fails with', async () => {
    const service = new MockSlackService();
    service.seedMessage({
      ts: '1700000000.000001',
      channelId: 'C1',
      channelName: 'eng',
      authorName: 'alex',
      text: 'hello',
      permalink: null,
      postedAt: new Date('2026-01-01T00:00:00.000Z'),
    });

    service.revokeToken();

    await expect(service.listMessages('C1')).rejects.toThrow(/invalid_auth/);
  });
});
