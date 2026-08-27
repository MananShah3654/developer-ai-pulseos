import { AnthropicProvider } from './anthropic-provider';
import { MockAIModelProvider } from './mock-provider';
import type { AIModelProvider } from './provider';

/**
 * Picks the real default provider or the labelled mock (§19), mirroring
 * `.env.example`'s own framing for `ANTHROPIC_API_KEY`: configured means
 * real, blank means the deterministic mock — never a silent substitute for a
 * real provider that was actually configured.
 */
export function getAIModelProvider(env: NodeJS.ProcessEnv = process.env): AIModelProvider {
  const apiKey = env['ANTHROPIC_API_KEY'];

  if (apiKey === undefined || apiKey.length === 0) {
    return new MockAIModelProvider();
  }

  return new AnthropicProvider({
    apiKey,
    model: env['AI_DEFAULT_MODEL'] ?? 'claude-sonnet-5',
    maxOutputTokens: Number(env['AI_MAX_OUTPUT_TOKENS'] ?? '4096'),
  });
}
