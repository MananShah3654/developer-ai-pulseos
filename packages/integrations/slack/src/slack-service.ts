/**
 * Provider-independent Slack interface (§79, Milestone 18) — the first
 * communication connector. Read-only: nothing in this milestone sends a
 * Slack message; sending is out of scope entirely, not merely
 * approval-gated (there is no write method to gate).
 */

export interface SlackMessageInfo {
  readonly ts: string;
  readonly channelId: string;
  readonly channelName: string;
  readonly authorName: string | null;
  readonly text: string;
  readonly permalink: string | null;
  readonly postedAt: Date;
}

export interface ListMessagesResult {
  readonly messages: readonly SlackMessageInfo[];
  readonly nextCursor: string | null;
}

export interface SlackService {
  listMessages(channelId: string, cursor?: string | null): Promise<ListMessagesResult>;
}
