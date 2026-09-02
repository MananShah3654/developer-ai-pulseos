import { authorize } from '@pulseos/auth';
import type { AiRepositories, DocumentRepositories, MeetingRepositories } from '@pulseos/database';
import type { TenantContext } from '@pulseos/domain';

/**
 * Usage tracking (§54, Milestone 12) — a read-only aggregation over data
 * this system already records, not a new write path or persisted entity.
 * No billing is implemented; this exists to support future plans and cost
 * controls, exactly what §54 scopes.
 *
 * Two honest limitations, not silently wrong data:
 *
 * - `toolCalls` is a proxy — the count of `EXECUTE` steps across every
 *   `AgentRun` (§18's Agent Execution Contract records one per run), which
 *   can undercount a run whose `EXECUTE` step covers more than one tool
 *   invocation inside `orchestrator.ts`'s multi-tool loop.
 * - `inputTokens`/`outputTokens` undercount today: only the `askAi`
 *   (`generateText`) path records them on its `AgentRun`. The
 *   `generateStructured` path (document/meeting/QA extraction and
 *   proposals) does not yet return usage data from the provider, so those
 *   runs contribute 0 — a documented follow-up, tracked in
 *   `docs/CURRENT_TASK.md`, not something this aggregation papers over.
 */
export interface UsageSummary {
  readonly aiRequests: number;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly toolCalls: number;
  readonly meetingsProcessed: number;
  readonly meetingMinutesProcessed: number;
  readonly documentsProcessed: number;
  readonly storageBytes: number;
}

export interface UsageServiceDeps {
  readonly ai: AiRepositories;
  readonly documents: DocumentRepositories;
  readonly meetings: MeetingRepositories;
}

/**
 * `agentRuns.listByOrganization` has no pagination cursor (it exists to
 * power a "recent activity" view, defaulting to 20) — this is a reporting
 * aggregation, not a paginated feed, so it asks for a large-but-finite cap
 * instead of silently truncating at that small default.
 */
const MAX_AGENT_RUNS_CONSIDERED = 10_000;

export async function getUsageSummary(deps: UsageServiceDeps, ctx: TenantContext): Promise<UsageSummary> {
  authorize(ctx, 'audit.read');

  const [agentRuns, documents, meetings] = await Promise.all([
    deps.ai.agentRuns.listByOrganization(ctx, MAX_AGENT_RUNS_CONSIDERED),
    deps.documents.documents.listByOrganization(ctx),
    deps.meetings.meetings.listByOrganization(ctx),
  ]);

  let inputTokens = 0;
  let outputTokens = 0;
  let toolCalls = 0;

  for (const run of agentRuns) {
    inputTokens += run.inputTokens ?? 0;
    outputTokens += run.outputTokens ?? 0;
    toolCalls += run.steps.filter((step) => step.step === 'EXECUTE').length;
  }

  const meetingMinutesProcessed = meetings.reduce((total, meeting) => {
    const lastSegment = meeting.segments.at(-1);
    return total + (lastSegment === undefined ? 0 : lastSegment.endSeconds / 60);
  }, 0);

  const storageBytes =
    documents.reduce((total, document) => total + document.sizeBytes, 0) +
    meetings.reduce((total, meeting) => total + meeting.sizeBytes, 0);

  return {
    aiRequests: agentRuns.length,
    inputTokens,
    outputTokens,
    toolCalls,
    meetingsProcessed: meetings.length,
    meetingMinutesProcessed: Math.round(meetingMinutesProcessed),
    documentsProcessed: documents.length,
    storageBytes,
  };
}
