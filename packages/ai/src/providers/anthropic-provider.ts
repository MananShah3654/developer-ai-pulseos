import { aiOutputInvalidError, externalProviderError, rateLimitedError } from '@pulseos/shared';
import { z } from 'zod';

import type {
  AIModelProvider,
  GenerateTextInput,
  GenerateTextResult,
  StructuredGenerationInput,
} from './provider';

/**
 * The real default provider (§19) — Anthropic's Messages API, called via
 * plain `fetch` rather than the SDK, since no other code in this repo needs
 * the SDK's surface (AGENT_PROTOCOL.md: don't add a dependency an existing
 * one already covers — `fetch` is a Node 22 built-in).
 *
 * `select-provider.ts` only ever constructs this when a real
 * `ANTHROPIC_API_KEY` secret resolves; this environment's `.env.example`
 * ships that blank, so this class is real, working code that has not been
 * exercised live here — the same "unverified live" situation already
 * documented for the Firestore integration tests and the Jira Cloud adapter.
 *
 * The API key is a platform-wide credential (one Anthropic account for the
 * whole deployment, not one per organization) rather than a per-org secret,
 * so it is configured directly from `ANTHROPIC_API_KEY` (§53's `SecretStore`
 * is for organization-scoped integration secrets — Jira's per-org OAuth
 * tokens, not this). It is never logged or placed in a prompt (§52).
 */

const API_URL = 'https://api.anthropic.com/v1/messages';
const ANTHROPIC_VERSION = '2023-06-01';

export interface AnthropicProviderConfig {
  readonly apiKey: string;
  readonly model: string;
  readonly maxOutputTokens: number;
}

interface AnthropicTextBlock {
  readonly type: 'text';
  readonly text: string;
}

interface AnthropicToolUseBlock {
  readonly type: 'tool_use';
  readonly name: string;
  readonly input: unknown;
}

interface AnthropicMessageResponse {
  readonly content: readonly (AnthropicTextBlock | AnthropicToolUseBlock)[];
  readonly usage: { readonly input_tokens: number; readonly output_tokens: number };
}

export class AnthropicProvider implements AIModelProvider {
  readonly name = 'anthropic';

  constructor(private readonly config: AnthropicProviderConfig) {}

  private headers(): Record<string, string> {
    return {
      'x-api-key': this.config.apiKey,
      'anthropic-version': ANTHROPIC_VERSION,
      'content-type': 'application/json',
    };
  }

  private async call(body: Record<string, unknown>): Promise<AnthropicMessageResponse> {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify(body),
    });

    if (response.status === 429) {
      throw rateLimitedError('Anthropic API rate limit exceeded', {
        code: 'ai.rate_limited',
        details: { retryAfter: response.headers.get('retry-after') },
      });
    }

    if (!response.ok) {
      const detail = await response.text().catch(() => '');

      throw externalProviderError(`Anthropic API request failed: ${response.status}`, {
        code: 'ai.provider_request_failed',
        details: { status: response.status, body: detail.slice(0, 500) },
      });
    }

    return (await response.json()) as AnthropicMessageResponse;
  }

  async generateText(input: GenerateTextInput): Promise<GenerateTextResult> {
    const response = await this.call({
      model: this.config.model,
      max_tokens: input.maxOutputTokens ?? this.config.maxOutputTokens,
      system: input.system,
      messages: [{ role: 'user', content: input.prompt }],
    });

    const text = response.content
      .filter((block): block is AnthropicTextBlock => block.type === 'text')
      .map((block) => block.text)
      .join('');

    return {
      text,
      inputTokens: response.usage.input_tokens,
      outputTokens: response.usage.output_tokens,
    };
  }

  async generateStructured<T>(input: StructuredGenerationInput<T>): Promise<T> {
    // Tool-forced JSON: the model must call this one tool, whose input_schema
    // is derived from the caller's Zod schema — never free-form prose parsed
    // after the fact (§20).
    const response = await this.call({
      model: this.config.model,
      max_tokens: input.maxOutputTokens ?? this.config.maxOutputTokens,
      system: input.system,
      messages: [{ role: 'user', content: input.prompt }],
      tools: [
        {
          name: input.schemaName,
          description: `Produce the structured result for ${input.schemaName}.`,
          input_schema: z.toJSONSchema(input.schema),
        },
      ],
      tool_choice: { type: 'tool', name: input.schemaName },
    });

    const toolUse = response.content.find(
      (block): block is AnthropicToolUseBlock =>
        block.type === 'tool_use' && block.name === input.schemaName,
    );

    if (toolUse === undefined) {
      throw aiOutputInvalidError(
        `Anthropic did not return the requested tool call "${input.schemaName}"`,
        {
          code: 'ai.tool_use_missing',
          details: { schemaName: input.schemaName },
        },
      );
    }

    const parsed = input.schema.safeParse(toolUse.input);

    if (!parsed.success) {
      throw aiOutputInvalidError(
        `Anthropic output failed schema validation for "${input.schemaName}": ${parsed.error.message}`,
        { code: 'ai.output_schema_invalid', details: { schemaName: input.schemaName } },
      );
    }

    return parsed.data;
  }

  async *streamText(input: GenerateTextInput): AsyncIterable<string> {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({
        model: this.config.model,
        max_tokens: input.maxOutputTokens ?? this.config.maxOutputTokens,
        system: input.system,
        messages: [{ role: 'user', content: input.prompt }],
        stream: true,
      }),
    });

    if (!response.ok || response.body === null) {
      throw externalProviderError(`Anthropic streaming request failed: ${response.status}`, {
        code: 'ai.provider_stream_failed',
        details: { status: response.status },
      });
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        if (!line.startsWith('data: ')) continue;

        const payload = JSON.parse(line.slice('data: '.length)) as {
          type: string;
          delta?: { type: string; text?: string };
        };

        if (payload.type === 'content_block_delta' && payload.delta?.type === 'text_delta') {
          yield payload.delta.text ?? '';
        }
      }
    }
  }
}
