import { externalProviderError, rateLimitedError } from '@pulseos/shared';

import type { ListMessagesResult, SlackMessageInfo, SlackService } from './slack-service';

/**
 * The real Slack Web API adapter (§79) — genuine implementation,
 * unverified live: no Slack app is configured in this environment
 * (`.env.example`), same category as every other real adapter here.
 */

const API_BASE = 'https://slack.com/api';

export interface SlackApiServiceConfig {
  readonly botToken: string;
}

interface ApiMessage {
  readonly ts: string;
  readonly user?: string;
  readonly text: string;
}

interface ApiChannelInfo {
  readonly channel: { readonly name: string };
}

interface ApiHistoryResponse {
  readonly ok: boolean;
  readonly error?: string;
  readonly messages: ApiMessage[];
  readonly response_metadata?: { readonly next_cursor?: string };
}

export class SlackApiService implements SlackService {
  constructor(private readonly config: SlackApiServiceConfig) {}

  private async request<T>(method: string, params: Record<string, string>): Promise<T> {
    const url = new URL(`${API_BASE}/${method}`);
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);

    const response = await fetch(url.toString(), {
      headers: { Authorization: `Bearer ${this.config.botToken}` },
    });

    if (response.status === 429) {
      throw rateLimitedError('Slack API rate limit exceeded', {
        code: 'slack.rate_limited',
        details: { retryAfter: response.headers.get('retry-after') },
      });
    }

    if (!response.ok) {
      throw externalProviderError(`Slack request failed: ${response.status}`, {
        code: 'slack.request_failed',
        details: { status: response.status, method },
      });
    }

    const json = (await response.json()) as T & { ok: boolean; error?: string };
    if (!json.ok) {
      const isAuthError = json.error === 'invalid_auth' || json.error === 'token_revoked';
      throw externalProviderError(`Slack API error: ${json.error ?? 'unknown'}`, {
        code: isAuthError ? 'slack.token_revoked' : 'slack.api_error',
        details: { method, error: json.error ?? null },
      });
    }

    return json;
  }

  async listMessages(channelId: string, cursor?: string | null): Promise<ListMessagesResult> {
    const [history, channelInfo] = await Promise.all([
      this.request<ApiHistoryResponse>('conversations.history', {
        channel: channelId,
        ...(cursor !== null && cursor !== undefined ? { cursor } : {}),
      }),
      this.request<ApiChannelInfo>('conversations.info', { channel: channelId }),
    ]);

    const messages: SlackMessageInfo[] = history.messages.map((message) => ({
      ts: message.ts,
      channelId,
      channelName: channelInfo.channel.name,
      authorName: message.user ?? null,
      text: message.text,
      permalink: null,
      postedAt: new Date(Number(message.ts) * 1000),
    }));

    return { messages, nextCursor: history.response_metadata?.next_cursor ?? null };
  }
}
