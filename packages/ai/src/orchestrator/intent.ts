import type { ContextFact, OrchestratorContext } from '../context/context';

/**
 * Deterministic question routing.
 *
 * This is a router, not natural-language understanding — it is honest about
 * that rather than pretending keyword matching is comprehension. The actual
 * language generation (real synthesis, when a real provider is configured)
 * happens afterward in `generateText`, over the facts this selects.
 */

export const INTENTS = ['BLOCKED', 'OVERLOADED', 'RISK', 'GENERAL'] as const;
export type Intent = (typeof INTENTS)[number];

export function classifyIntent(question: string): Intent {
  const normalized = question.toLowerCase();

  if (normalized.includes('block')) return 'BLOCKED';
  if (normalized.includes('overload') || normalized.includes('workload')) return 'OVERLOADED';
  if (normalized.includes('risk')) return 'RISK';
  return 'GENERAL';
}

function joinFacts(facts: readonly ContextFact[], emptyMessage: string): string {
  return facts.length === 0 ? emptyMessage : facts.map((fact) => fact.fact).join(' ');
}

/** The deterministic draft that becomes `generateText`'s prompt (§56: grounded, not invented). */
export function draftAnswer(intent: Intent, context: OrchestratorContext): string {
  switch (intent) {
    case 'BLOCKED':
      return joinFacts(
        context.facts.filter((fact) => fact.sourceType === 'WORK_ITEM'),
        'Nothing is blocked right now.',
      );
    case 'OVERLOADED':
      return joinFacts(
        context.facts.filter(
          (fact) => fact.sourceType === 'WORKLOAD' && fact.fact.includes('overloaded'),
        ),
        'No one is overloaded right now.',
      );
    case 'RISK':
      return joinFacts(
        context.facts.filter((fact) => fact.sourceType === 'PROJECT'),
        'No projects are currently at risk.',
      );
    case 'GENERAL':
      return joinFacts(context.facts, 'No information is available yet.');
  }
}
