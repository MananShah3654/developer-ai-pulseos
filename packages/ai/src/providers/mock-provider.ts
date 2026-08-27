import { aiOutputInvalidError } from '@pulseos/shared';

import type {
  AIModelProvider,
  GenerateTextInput,
  GenerateTextResult,
  StructuredGenerationInput,
} from './provider';

/**
 * The labelled mock model provider — what actually runs in this environment,
 * since `.env.example` ships no `ANTHROPIC_API_KEY` (see `select-provider.ts`).
 *
 * It does no language generation of its own. That is deliberate, not a
 * shortcut: a mock that *pretended* to understand language would be exactly
 * the "silently replace a real integration with fake data" this project's
 * process rules forbid (AGENT_PROTOCOL.md). Instead:
 *
 * - `generateText` returns the caller's `prompt` verbatim. The orchestrator
 *   is responsible for making that prompt already be the answer — built
 *   deterministically from tool results — so a mock run is truthful about
 *   being deterministic rather than faking fluency.
 * - `generateStructured` does real work: it extracts a JSON object from the
 *   prompt and validates it against the caller's Zod schema, so a mock run
 *   still exercises the exact §20 validation boundary a real model's output
 *   would have to pass. It invents no field values.
 */
export class MockAIModelProvider implements AIModelProvider {
  readonly name = 'mock';

  async generateText(input: GenerateTextInput): Promise<GenerateTextResult> {
    const text = input.prompt.trim();

    return {
      text,
      inputTokens: estimateTokens(input.system + input.prompt),
      outputTokens: estimateTokens(text),
    };
  }

  async generateStructured<T>(input: StructuredGenerationInput<T>): Promise<T> {
    const match = /\{[\s\S]*\}/.exec(input.prompt);

    if (match === null) {
      throw aiOutputInvalidError(
        `Mock provider found no JSON object in the prompt for schema "${input.schemaName}"`,
        { code: 'ai.mock_no_json', details: { schemaName: input.schemaName } },
      );
    }

    let parsed: unknown;

    try {
      parsed = JSON.parse(match[0]);
    } catch (cause) {
      throw aiOutputInvalidError(
        `Mock provider found malformed JSON for schema "${input.schemaName}"`,
        {
          code: 'ai.mock_json_invalid',
          details: { schemaName: input.schemaName },
          cause,
        },
      );
    }

    const result = input.schema.safeParse(parsed);

    if (!result.success) {
      throw aiOutputInvalidError(
        `Mock provider output failed schema validation for "${input.schemaName}": ${result.error.message}`,
        { code: 'ai.output_schema_invalid', details: { schemaName: input.schemaName } },
      );
    }

    return result.data;
  }

  async *streamText(input: GenerateTextInput): AsyncIterable<string> {
    const result = await this.generateText(input);
    yield result.text;
  }
}

/** Rough, deliberately approximate — this is a mock; real usage tracking comes from a real provider's response. */
function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}
