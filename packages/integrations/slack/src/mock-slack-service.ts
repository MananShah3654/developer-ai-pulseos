import { externalProviderError } from '@pulseos/shared';

import type { ListMessagesResult, SlackMessageInfo, SlackService } from './slack-service';

/**
 * The labelled mock Slack adapter (§79) — used automatically when no
 * real Slack app is configured. Real working code: paginates a seeded
 * set, and `revokeToken()` is a genuine test seam for the required
 * revoked-token-handling scenario — it makes every subsequent call fail
 * exactly the way `SlackApiService` fails against a real revoked token.
 */
export class MockSlackService implements SlackService {
  private readonly messagesByChannel = new Map<string, SlackMessageInfo[]>();
  private readonly pageSize: number;
  private revoked = false;

  constructor(pageSize = 25) {
    this.pageSize = pageSize;
  }

  seedMessage(message: SlackMessageInfo): void {
    const existing = this.messagesByChannel.get(message.channelId) ?? [];
    this.messagesByChannel.set(message.channelId, [...existing, message]);
  }

  revokeToken(): void {
    this.revoked = true;
  }

  async listMessages(channelId: string, cursor?: string | null): Promise<ListMessagesResult> {
    if (this.revoked) {
      throw externalProviderError('Slack API error: invalid_auth', {
        code: 'slack.token_revoked',
        details: { channelId },
      });
    }

    const all = this.messagesByChannel.get(channelId) ?? [];
    const start = cursor === null || cursor === undefined ? 0 : Number(cursor);
    const slice = all.slice(start, start + this.pageSize);
    const nextStart = start + this.pageSize;

    return { messages: slice, nextCursor: nextStart < all.length ? String(nextStart) : null };
  }
}
