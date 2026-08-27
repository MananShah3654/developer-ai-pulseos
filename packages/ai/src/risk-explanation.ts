import { RISK_EXPLANATION_SYSTEM_PROMPT } from './prompts/risk-explanation.v1';
import type { AIModelProvider } from './providers/provider';

/**
 * The AI explanation layer over deterministic delivery signals (§40,
 * Milestone 10) — "the rule engine computes facts, AI only narrates them."
 * The prompt *is* the deterministic facts joined together; the mock
 * provider (per its own doc comment) returns exactly that text back, so a
 * mock-mode explanation is still 100% traceable to real signal reasons —
 * nothing is added, only a real provider would rephrase it.
 */
export async function explainDeliverySignals(
  provider: AIModelProvider,
  reasons: readonly string[],
): Promise<string> {
  const draft = reasons.length === 0 ? 'Nothing is currently flagged.' : reasons.join(' ');

  const result = await provider.generateText({
    system: RISK_EXPLANATION_SYSTEM_PROMPT,
    prompt: draft,
  });
  return result.text;
}
