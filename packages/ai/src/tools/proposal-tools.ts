import { PROPOSAL_SYSTEM_PROMPT } from '../prompts/proposal.v1';
import type { AIModelProvider } from '../providers/provider';
import { type ProposedWorkItem, ProposedWorkItemSchema } from '../schemas/proposed-work-item';
import { defineTool, type ToolDefinition } from './types';

export interface CreateProposalInput {
  readonly requestText: string;
  /** Where this proposal came from, for the evidence entry — real provenance, not invented. */
  readonly agentRunId: string;
}

/**
 * `work.createProposal` (§21) — auto-allowed under §22 ("prepare proposed
 * tasks"), because it never writes anything: it only ever returns a
 * `ProposedWorkItem`. Turning one into a real `WorkItem` is a separate,
 * human-initiated action outside the AI orchestrator entirely.
 */
export function createProposalTool(
  provider: AIModelProvider,
): ToolDefinition<CreateProposalInput, ProposedWorkItem> {
  return defineTool({
    name: 'work.createProposal',
    actionType: 'work.createProposal',
    description: 'Draft a structured work item proposal from free text. Never writes a WorkItem.',
    run: async ({ requestText, agentRunId }) => {
      const draft = buildDeterministicDraft(requestText, agentRunId);

      const prompt = [
        `User request:\n${requestText.trim()}`,
        '',
        "Deterministic draft proposal (a starting point — refine it using the user's request above, staying grounded in what they actually asked for):",
        JSON.stringify(draft),
      ].join('\n');

      return provider.generateStructured({
        system: PROPOSAL_SYSTEM_PROMPT,
        prompt,
        schema: ProposedWorkItemSchema,
        schemaName: 'ProposedWorkItem',
      });
    },
  });
}

/**
 * What runs with no model at all: the mock provider validates and passes
 * this straight through, so this is also the honest floor for real
 * providers — a title taken from the request's first sentence, everything
 * else left unassumed, and a low confidence that says exactly that.
 */
function buildDeterministicDraft(requestText: string, agentRunId: string): ProposedWorkItem {
  const firstLine = requestText.split(/\n|\.(?=\s|$)/)[0]?.trim() ?? '';
  const title = firstLine.length >= 3 ? firstLine.slice(0, 200) : 'Untitled request';

  return {
    type: 'TASK',
    title,
    description: requestText.trim(),
    priority: 'MEDIUM',
    suggestedAssigneeId: null,
    dueAt: null,
    confidence: 0.3,
    evidence: [{ sourceType: 'CHAT', sourceId: agentRunId }],
  };
}
