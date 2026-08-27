import { createWorkItemForContext, listWorkItems } from '@pulseos/application';
import type { WorkServiceDeps } from '@pulseos/application';
import { authorize } from '@pulseos/auth';
import type { AiRepositories, MeetingRepositories } from '@pulseos/database';
import {
  addExternalLink,
  type AgentRun,
  type AgentStepName,
  type Approval,
  type Commitment,
  completeAgentRun,
  createAuditLogEntry,
  createCommitment,
  type DuplicateCandidate,
  failAgentRun,
  findDuplicateCandidates,
  recordAgentAction,
  recordAgentStep,
  requestApproval,
  startAgentRun,
  type TenantContext,
} from '@pulseos/domain';
import { AppError } from '@pulseos/shared';
import { z } from 'zod';

import { classifyAction } from '../policy/action-policy';
import { MEETING_EXTRACTION_PROMPT_VERSION } from '../prompts/meeting-extraction.v1';
import type { MeetingExtractedItem, MeetingExtractionResult } from '../schemas/meeting-extraction';

/**
 * The meeting write path (§18, §22, §31, Milestone 9) — the same shape as
 * `document-orchestrator.ts`: one `AgentRun` for the whole extraction,
 * `Approval`-gated proposals for every item that could become a real
 * `WorkItem`, and commitments recorded directly (§22 auto-allows
 * "extract requirements" — a `Commitment` is a record of what was said, not
 * a write that changes real work state, so it needs no approval).
 */

export interface MeetingOrchestratorDeps extends WorkServiceDeps {
  readonly ai: AiRepositories;
  readonly meetings: MeetingRepositories;
}

export const MeetingWorkItemPayloadSchema = z.object({
  actionType: z.literal('work.createFromMeeting'),
  meetingId: z.string(),
  extractionItemIndex: z.number().int().min(0),
  projectId: z.string(),
  workItemType: z.enum(['TASK', 'BUG', 'FEATURE', 'REQUIREMENT', 'FOLLOW_UP']),
  title: z.string().min(3),
  description: z.string(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
  dueAtIso: z.string().nullable(),
  timestampStartSeconds: z.number().nullable(),
  timestampEndSeconds: z.number().nullable(),
});
export type MeetingWorkItemPayload = z.infer<typeof MeetingWorkItemPayloadSchema>;

/** Never `EPIC` — a single extracted item never proposes something that large. */
const EXTRACTED_TO_WORK_ITEM_TYPE: Record<
  MeetingExtractedItem['type'],
  MeetingWorkItemPayload['workItemType']
> = {
  REQUIREMENT: 'REQUIREMENT',
  ACTION: 'TASK',
  DECISION: 'TASK',
  RISK: 'TASK',
  BUG: 'BUG',
};

export interface ProposeWorkFromMeetingInput {
  readonly meetingId: string;
  readonly projectId: string;
  readonly extraction: MeetingExtractionResult;
}

export interface ProposeWorkFromMeetingResult {
  readonly agentRun: AgentRun;
  readonly approvals: readonly Approval[];
  readonly commitments: readonly Commitment[];
  readonly duplicatesByItemIndex: ReadonlyMap<number, readonly DuplicateCandidate[]>;
}

function truncate(text: string, max = 200): string {
  return text.length <= max ? text : `${text.slice(0, max)}…`;
}

function step(run: AgentRun, name: AgentStepName, summary: string, now: Date): AgentRun {
  return recordAgentStep(run, name, summary, now);
}

/** ISO date strings the model might produce with no timezone — treated as UTC midnight, never silently dropped or crashed on. */
function parseDueAt(dueAtIso: string | null): Date | null {
  if (dueAtIso === null) return null;

  const parsed = new Date(dueAtIso);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export async function proposeWorkFromMeetingExtraction(
  deps: MeetingOrchestratorDeps,
  ctx: TenantContext,
  input: ProposeWorkFromMeetingInput,
): Promise<ProposeWorkFromMeetingResult> {
  authorize(ctx, 'ai.execute');

  const now = deps.clock.now();
  const startedAtMs = Date.now();

  let run = startAgentRun({
    id: deps.ids.next('run'),
    organizationId: ctx.organizationId,
    userId: ctx.userId,
    agentName: 'meeting-extraction',
    modelProvider: 'deterministic',
    promptVersion: MEETING_EXTRACTION_PROMPT_VERSION,
    inputSummary: truncate(input.extraction.summary),
    now,
  });
  run = await deps.ai.agentRuns.create(ctx, run);

  const approvals: Approval[] = [];
  const commitments: Commitment[] = [];
  const duplicatesByItemIndex = new Map<number, readonly DuplicateCandidate[]>();

  try {
    run = step(
      run,
      'OBSERVE',
      `Meeting extraction produced ${input.extraction.items.length} item(s) and ${input.extraction.commitments.length} commitment(s).`,
      now,
    );
    run = step(run, 'UNDERSTAND', truncate(input.extraction.summary), now);

    const internalItems = await listWorkItems(deps, ctx, { projectId: input.projectId });

    run = step(
      run,
      'PLAN',
      `Checking ${input.extraction.items.length} item(s) for duplicates before proposing.`,
      now,
    );
    run = step(run, 'AUTHORIZE', 'ai.execute authorized for this user.', now);

    const decision = classifyAction('work.createFromMeeting');
    run = step(run, 'POLICY_CHECK', `work.createFromMeeting classified ${decision}.`, now);
    run = step(
      run,
      'APPROVAL_IF_REQUIRED',
      'Proposing one approval per extracted item; recording commitments directly.',
      now,
    );

    for (const commitmentDraft of input.extraction.commitments) {
      const commitment = await deps.meetings.commitments.create(
        ctx,
        createCommitment({
          id: deps.ids.next('commit'),
          organizationId: ctx.organizationId,
          projectId: input.projectId,
          personName: commitmentDraft.personName,
          text: commitmentDraft.text,
          dueAt: parseDueAt(commitmentDraft.dueAtIso),
          source: {
            meetingId: input.meetingId,
            timestampStartSeconds: commitmentDraft.timestampStartSeconds,
            timestampEndSeconds: commitmentDraft.timestampEndSeconds,
          },
          now,
        }),
      );
      commitments.push(commitment);

      run = recordAgentAction(run, {
        toolName: 'meeting.recordCommitment',
        actionType: 'work.createProposal',
        input: { text: commitmentDraft.text },
        output: { commitmentId: commitment.id },
        result: 'SUCCESS',
        approvalId: null,
        durationMs: 0,
        at: now,
      });
    }

    for (const [index, item] of input.extraction.items.entries()) {
      const candidates = findDuplicateCandidates(
        item.title,
        internalItems.map((existing) => ({
          source: 'INTERNAL_WORK_ITEM' as const,
          id: existing.id,
          title: existing.title,
        })),
      );
      if (candidates.length > 0) duplicatesByItemIndex.set(index, candidates);

      const payload: MeetingWorkItemPayload = {
        actionType: 'work.createFromMeeting',
        meetingId: input.meetingId,
        extractionItemIndex: index,
        projectId: input.projectId,
        workItemType: EXTRACTED_TO_WORK_ITEM_TYPE[item.type],
        title: item.title,
        description: item.description,
        priority: item.priority ?? 'MEDIUM',
        dueAtIso: item.dueAtIso,
        timestampStartSeconds: item.timestampStartSeconds,
        timestampEndSeconds: item.timestampEndSeconds,
      };

      let approval = requestApproval({
        id: deps.ids.next('appr'),
        organizationId: ctx.organizationId,
        actionType: 'work.createFromMeeting',
        requestedByAgent: run.agentName,
        agentRunId: run.id,
        targetType: 'WorkItem',
        targetId: null,
        payload,
        now,
      });
      approval = await deps.ai.approvals.create(ctx, approval);
      approvals.push(approval);

      run = recordAgentAction(run, {
        toolName: 'work.createFromMeeting',
        actionType: 'work.createFromMeeting',
        input: { title: item.title, timestampStartSeconds: item.timestampStartSeconds },
        output: { approvalId: approval.id },
        result: 'PENDING_APPROVAL',
        approvalId: approval.id,
        durationMs: 0,
        at: now,
      });
    }

    run = step(
      run,
      'EXECUTE',
      `Requested ${approvals.length} approval(s) and recorded ${commitments.length} commitment(s) — no WorkItem created yet.`,
      now,
    );
    run = step(
      run,
      'VERIFY',
      duplicatesByItemIndex.size > 0
        ? `Surfaced possible duplicates for ${duplicatesByItemIndex.size} item(s).`
        : 'No likely duplicates found.',
      now,
    );

    for (const approval of approvals) {
      await deps.ai.auditLog.create(
        ctx,
        createAuditLogEntry({
          id: deps.ids.next('audit'),
          organizationId: ctx.organizationId,
          userId: ctx.userId,
          agentRunId: run.id,
          agentName: run.agentName,
          actionType: 'work.createFromMeeting',
          targetType: 'WorkItem',
          approvalId: approval.id,
          result: 'SUCCESS',
          detail: 'Approval requested',
          correlationId: run.id,
          now,
        }),
      );
    }
    run = step(
      run,
      'AUDIT',
      `Audit log entries written for ${approvals.length} proposal(s) and ${commitments.length} commitment(s).`,
      now,
    );
    run = step(run, 'FOLLOW_UP', 'Waiting for an approver to review each proposal.', now);

    run = completeAgentRun(run, {
      result: `Proposed ${approvals.length} work item(s) and recorded ${commitments.length} commitment(s) from the meeting.`,
      now,
      latencyMs: Date.now() - startedAtMs,
    });
    run = await deps.ai.agentRuns.update(ctx, run);

    return { agentRun: run, approvals, commitments, duplicatesByItemIndex };
  } catch (error) {
    const failed = failAgentRun(run, AppError.from(error).message, deps.clock.now());
    await deps.ai.agentRuns.update(ctx, failed);
    throw error;
  }
}

/**
 * Executes an approved `work.createFromMeeting` action — called from
 * `write-orchestrator.ts`'s `executeApproval`, which owns the idempotency
 * guard (checked before this is ever reached, same as the Jira and
 * document-createFromDocument branches).
 */
export async function executeCreateWorkItemFromMeeting(
  deps: WorkServiceDeps,
  ctx: TenantContext,
  payload: MeetingWorkItemPayload,
  now: Date,
): Promise<unknown> {
  const dueAt = payload.dueAtIso === null ? null : new Date(payload.dueAtIso);

  const workItem = await createWorkItemForContext(deps, ctx, {
    projectId: payload.projectId,
    type: payload.workItemType,
    title: payload.title,
    description: payload.description,
    priority: payload.priority,
    dueAt: dueAt !== null && !Number.isNaN(dueAt.getTime()) ? dueAt : null,
    source: 'MEETING',
  });

  const linked = addExternalLink(
    workItem,
    { type: 'MEETING', externalId: payload.meetingId, url: null },
    now,
  );
  if (linked !== workItem) await deps.work.workItems.update(ctx, linked);

  return {
    workItemId: workItem.id,
    timestampStartSeconds: payload.timestampStartSeconds,
    timestampEndSeconds: payload.timestampEndSeconds,
  };
}
