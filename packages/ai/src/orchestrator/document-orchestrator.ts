import { createWorkItemForContext, listWorkItems } from '@pulseos/application';
import type { WorkServiceDeps } from '@pulseos/application';
import { authorize } from '@pulseos/auth';
import type { AiRepositories } from '@pulseos/database';
import {
  addExternalLink,
  type AgentRun,
  type AgentStepName,
  type Approval,
  completeAgentRun,
  createAuditLogEntry,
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

import { DOCUMENT_EXTRACTION_PROMPT_VERSION } from '../prompts/document-extraction.v1';
import type {
  DocumentExtractedItem,
  DocumentExtractionResult,
} from '../schemas/document-extraction';
import { classifyAction } from '../policy/action-policy';

/**
 * The document write path (§18, §22, §32, Milestone 8) — the same shape as
 * `write-orchestrator.ts`'s Jira path: EXECUTE means "request approval,"
 * never "create the WorkItem." One `AgentRun` covers the whole extraction
 * (§24's chain example — "AI detected requirement → AI proposed" — is one
 * event producing several proposals, not one run per proposal); each
 * extracted item still gets its own `Approval`, reviewed and executed
 * independently.
 */

export interface DocumentOrchestratorDeps extends WorkServiceDeps {
  readonly ai: AiRepositories;
}

export const DocumentWorkItemPayloadSchema = z.object({
  actionType: z.literal('work.createFromDocument'),
  documentId: z.string(),
  extractionItemIndex: z.number().int().min(0),
  projectId: z.string(),
  workItemType: z.enum(['TASK', 'BUG', 'FEATURE', 'REQUIREMENT', 'FOLLOW_UP']),
  title: z.string().min(3),
  description: z.string(),
  pageNumber: z.number().int().min(1).nullable(),
});
export type DocumentWorkItemPayload = z.infer<typeof DocumentWorkItemPayloadSchema>;

/** Never `EPIC` — a single-item document extraction never proposes something that large. */
const EXTRACTED_TO_WORK_ITEM_TYPE: Record<
  DocumentExtractedItem['type'],
  DocumentWorkItemPayload['workItemType']
> = {
  REQUIREMENT: 'REQUIREMENT',
  ACTION: 'TASK',
  DECISION: 'TASK',
  RISK: 'TASK',
  BUG: 'BUG',
};

export interface ProposeWorkFromDocumentInput {
  readonly documentId: string;
  readonly projectId: string;
  readonly extraction: DocumentExtractionResult;
}

export interface ProposeWorkFromDocumentResult {
  readonly agentRun: AgentRun;
  readonly approvals: readonly Approval[];
  readonly duplicatesByItemIndex: ReadonlyMap<number, readonly DuplicateCandidate[]>;
}

function truncate(text: string, max = 200): string {
  return text.length <= max ? text : `${text.slice(0, max)}…`;
}

function step(run: AgentRun, name: AgentStepName, summary: string, now: Date): AgentRun {
  return recordAgentStep(run, name, summary, now);
}

export async function proposeWorkFromDocumentExtraction(
  deps: DocumentOrchestratorDeps,
  ctx: TenantContext,
  input: ProposeWorkFromDocumentInput,
): Promise<ProposeWorkFromDocumentResult> {
  authorize(ctx, 'ai.execute');

  const now = deps.clock.now();
  const startedAtMs = Date.now();

  let run = startAgentRun({
    id: deps.ids.next('run'),
    organizationId: ctx.organizationId,
    userId: ctx.userId,
    agentName: 'document-extraction',
    modelProvider: 'deterministic',
    promptVersion: DOCUMENT_EXTRACTION_PROMPT_VERSION,
    inputSummary: truncate(input.extraction.summary),
    now,
  });
  run = await deps.ai.agentRuns.create(ctx, run);

  const approvals: Approval[] = [];
  const duplicatesByItemIndex = new Map<number, readonly DuplicateCandidate[]>();

  try {
    run = step(
      run,
      'OBSERVE',
      `Document extraction produced ${input.extraction.items.length} item(s).`,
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

    const decision = classifyAction('work.createFromDocument');
    run = step(run, 'POLICY_CHECK', `work.createFromDocument classified ${decision}.`, now);
    run = step(run, 'APPROVAL_IF_REQUIRED', 'Proposing one approval per extracted item.', now);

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

      const payload: DocumentWorkItemPayload = {
        actionType: 'work.createFromDocument',
        documentId: input.documentId,
        extractionItemIndex: index,
        projectId: input.projectId,
        workItemType: EXTRACTED_TO_WORK_ITEM_TYPE[item.type],
        title: item.title,
        description: item.description,
        pageNumber: item.pageNumber,
      };

      let approval = requestApproval({
        id: deps.ids.next('appr'),
        organizationId: ctx.organizationId,
        actionType: 'work.createFromDocument',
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
        toolName: 'work.createFromDocument',
        actionType: 'work.createFromDocument',
        input: { title: item.title, pageNumber: item.pageNumber },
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
      `Requested ${approvals.length} approval(s) — no WorkItem created yet.`,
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
          actionType: 'work.createFromDocument',
          targetType: 'WorkItem',
          approvalId: approval.id,
          result: 'SUCCESS',
          detail: 'Approval requested',
          correlationId: run.id,
          now,
        }),
      );
    }
    run = step(run, 'AUDIT', `Audit log entries written for ${approvals.length} proposal(s).`, now);
    run = step(run, 'FOLLOW_UP', 'Waiting for an approver to review each proposal.', now);

    run = completeAgentRun(run, {
      result: `Proposed ${approvals.length} work item(s) from the document.`,
      now,
      latencyMs: Date.now() - startedAtMs,
    });
    run = await deps.ai.agentRuns.update(ctx, run);

    return { agentRun: run, approvals, duplicatesByItemIndex };
  } catch (error) {
    const failed = failAgentRun(run, AppError.from(error).message, deps.clock.now());
    await deps.ai.agentRuns.update(ctx, failed);
    throw error;
  }
}

/**
 * Executes an approved `work.createFromDocument` action — called from
 * `write-orchestrator.ts`'s `executeApproval`, which owns the idempotency
 * guard (checked before this is ever reached, same as the Jira branch).
 */
export async function executeCreateWorkItemFromDocument(
  deps: WorkServiceDeps,
  ctx: TenantContext,
  payload: DocumentWorkItemPayload,
  now: Date,
): Promise<unknown> {
  const workItem = await createWorkItemForContext(deps, ctx, {
    projectId: payload.projectId,
    type: payload.workItemType,
    title: payload.title,
    description: payload.description,
    source: 'DOCUMENT',
  });

  const linked = addExternalLink(
    workItem,
    { type: 'DOCUMENT', externalId: payload.documentId, url: null },
    now,
  );
  if (linked !== workItem) await deps.work.workItems.update(ctx, linked);

  return { workItemId: workItem.id, pageNumber: payload.pageNumber };
}
