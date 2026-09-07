import { listWorkItems, resumeAgentJobForContext } from '@pulseos/application';
import type { WorkServiceDeps } from '@pulseos/application';
import { authorize } from '@pulseos/auth';
import type { AgentJobRepository, AiRepositories, IntegrationRepositories } from '@pulseos/database';
import {
  addExternalLink,
  type AgentRun,
  type AgentStepName,
  type Approval,
  approveApproval,
  completeAgentRun,
  createAuditLogEntry,
  createJiraIssueSnapshot,
  type DuplicateCandidate,
  type DuplicateCandidateSource,
  failAgentRun,
  findDuplicateCandidates,
  markApprovalExecuted,
  recordAgentStep,
  rejectApproval,
  requestApproval,
  startAgentRun,
  type TenantContext,
} from '@pulseos/domain';
import type { JiraCreateIssueInput, JiraIssueType, JiraService } from '@pulseos/integrations-jira';
import { AppError, conflictError, notFoundError, validationError } from '@pulseos/shared';
import { z } from 'zod';

import {
  DocumentWorkItemPayloadSchema,
  executeCreateWorkItemFromDocument,
} from './document-orchestrator';
import {
  executeCreateWorkItemFromMeeting,
  MeetingWorkItemPayloadSchema,
} from './meeting-orchestrator';
import { executeCreateBugFromQaReport, QaBugReportPayloadSchema } from './qa-orchestrator';
import { classifyAction } from '../policy/action-policy';

/**
 * The write path (§18, §22, §23, Milestone 6) — the same execution contract
 * as `orchestrator.ts`, but EXECUTE means "request approval," never
 * "perform the write." The write itself only ever happens in
 * `executeApproval`, guarded by the idempotency check that is the whole
 * point of §50: a retried execution must not create a second Jira issue.
 */

/** Flattened for the same reason `AskAiDeps` is — see `orchestrator.ts`. */
export interface WriteOrchestratorDeps extends WorkServiceDeps {
  readonly ai: AiRepositories;
  readonly integrations: IntegrationRepositories;
  readonly jira: JiraService;
  readonly agentJobs: AgentJobRepository;
}

const UpdateIssuePayload = z.object({
  actionType: z.literal('jira.updateIssue'),
  key: z.string().min(1),
  summary: z.string().min(3).optional(),
  description: z.string().nullable().optional(),
});
const AssignIssuePayload = z.object({
  actionType: z.literal('jira.assignIssue'),
  key: z.string().min(1),
  accountId: z.string().nullable(),
});
const AddCommentPayload = z.object({
  actionType: z.literal('jira.addComment'),
  key: z.string().min(1),
  body: z.string().min(1),
});
const TransitionIssuePayload = z.object({
  actionType: z.literal('jira.transitionIssue'),
  key: z.string().min(1),
  transitionId: z.string().min(1),
});

/** What a caller submits when proposing a create — the Jira project key isn't theirs to supply, it comes from this org's project mapping. */
const CreateIssueInputPayload = z.object({
  actionType: z.literal('jira.createIssue'),
  issueType: z.enum(['Task', 'Bug', 'Story', 'Epic']),
  summary: z.string().min(3),
  description: z.string().nullable().optional(),
});

const JiraActionPayloadSchema = z.discriminatedUnion('actionType', [
  CreateIssueInputPayload,
  UpdateIssuePayload,
  AssignIssuePayload,
  AddCommentPayload,
  TransitionIssuePayload,
]);
export type JiraActionPayload = z.infer<typeof JiraActionPayloadSchema>;

/** What actually gets stored on the `Approval` and read back at execution time — createIssue gains the resolved `projectKey`. */
const JiraExecutionPayloadSchema = z.discriminatedUnion('actionType', [
  CreateIssueInputPayload.extend({ projectKey: z.string().min(1) }),
  UpdateIssuePayload,
  AssignIssuePayload,
  AddCommentPayload,
  TransitionIssuePayload,
]);
export type JiraExecutionPayload = z.infer<typeof JiraExecutionPayloadSchema>;

export interface ProposeJiraActionInput {
  readonly projectId: string;
  readonly targetWorkItemId?: string | null;
  /**
   * `unknown`, not `JiraActionPayload`, on purpose: this is an API-route
   * trust boundary (a caller's request body), and `JiraActionPayloadSchema.parse`
   * below is the actual validation — a compile-time type here would only
   * assert a guarantee the caller cannot actually give.
   */
  readonly payload: unknown;
}

export interface ProposeJiraActionResult {
  readonly agentRun: AgentRun;
  readonly approval: Approval;
  readonly duplicates: readonly DuplicateCandidate[];
}

function truncate(text: string, max = 200): string {
  return text.length <= max ? text : `${text.slice(0, max)}…`;
}

function step(run: AgentRun, name: AgentStepName, summary: string, now: Date): AgentRun {
  return recordAgentStep(run, name, summary, now);
}

function summaryOf(payload: JiraActionPayload): string {
  switch (payload.actionType) {
    case 'jira.createIssue':
      return payload.summary;
    case 'jira.updateIssue':
      return `Update ${payload.key}`;
    case 'jira.assignIssue':
      return `Assign ${payload.key}`;
    case 'jira.addComment':
      return `Comment on ${payload.key}`;
    case 'jira.transitionIssue':
      return `Transition ${payload.key}`;
  }
}

/**
 * Proposes one Jira write, gated by the Action Policy Engine. Every branch
 * of `JiraActionPayload` is classified `REQUIRES_APPROVAL` today (§22) — this
 * still checks, rather than assuming, so a future policy change is honored
 * automatically instead of silently bypassed here.
 */
export async function proposeJiraAction(
  deps: WriteOrchestratorDeps,
  ctx: TenantContext,
  input: ProposeJiraActionInput,
): Promise<ProposeJiraActionResult> {
  authorize(ctx, 'ai.execute');

  const payload = JiraActionPayloadSchema.parse(input.payload);
  const mapping = await deps.integrations.jiraProjectMappings.findByProjectId(ctx, input.projectId);

  if (mapping === null) {
    throw notFoundError(`No Jira project mapping for project ${input.projectId}`, {
      code: 'jira.mapping_missing',
      userMessage: 'Connect this project to a Jira project before proposing Jira work.',
    });
  }

  const now = deps.clock.now();
  const startedAtMs = Date.now();

  let run = startAgentRun({
    id: deps.ids.next('run'),
    organizationId: ctx.organizationId,
    userId: ctx.userId,
    agentName: 'jira-proposal',
    modelProvider: 'deterministic',
    promptVersion: 'jira-proposal.v1',
    inputSummary: truncate(summaryOf(payload)),
    now,
  });
  run = await deps.ai.agentRuns.create(ctx, run);

  try {
    run = step(
      run,
      'OBSERVE',
      `Proposed ${payload.actionType}: ${truncate(summaryOf(payload))}`,
      now,
    );
    run = step(run, 'UNDERSTAND', `Mapped to Jira project ${mapping.jiraProjectKey}.`, now);

    let duplicates: readonly DuplicateCandidate[] = [];

    if (payload.actionType === 'jira.createIssue') {
      const [internalItems, jiraMatches] = await Promise.all([
        listWorkItems(deps, ctx, { projectId: input.projectId }),
        deps.jira.searchIssues({ projectKey: mapping.jiraProjectKey, text: payload.summary }),
      ]);

      const candidates: DuplicateCandidateSource[] = [
        ...internalItems.map((item) => ({
          source: 'INTERNAL_WORK_ITEM' as const,
          id: item.id,
          title: item.title,
        })),
        ...jiraMatches.map((issue) => ({
          source: 'JIRA_ISSUE' as const,
          id: issue.key,
          title: issue.summary,
        })),
      ];

      duplicates = findDuplicateCandidates(payload.summary, candidates);
    }

    run = step(
      run,
      'PLAN',
      payload.actionType === 'jira.createIssue'
        ? `Found ${duplicates.length} possible duplicate(s) before proposing create.`
        : 'No duplicate check needed for a non-create action.',
      now,
    );
    run = step(run, 'AUTHORIZE', 'ai.execute authorized for this user.', now);

    const decision = classifyAction(payload.actionType);
    run = step(run, 'POLICY_CHECK', `${payload.actionType} classified ${decision}.`, now);

    if (decision !== 'REQUIRES_APPROVAL') {
      // Not reachable with today's fixed policy table (every Jira write
      // requires approval) — guarded rather than assumed, per this file's
      // own doc comment.
      throw conflictError(`${payload.actionType} is not currently proposable (${decision})`, {
        code: 'ai.action_not_proposable',
        details: { actionType: payload.actionType, decision },
      });
    }

    const executionPayload: JiraExecutionPayload =
      payload.actionType === 'jira.createIssue'
        ? { ...payload, projectKey: mapping.jiraProjectKey }
        : payload;

    let approval = requestApproval({
      id: deps.ids.next('appr'),
      organizationId: ctx.organizationId,
      actionType: payload.actionType,
      requestedByAgent: run.agentName,
      agentRunId: run.id,
      targetType: 'JiraIssue',
      targetId: input.targetWorkItemId ?? null,
      payload: executionPayload,
      now,
    });
    approval = await deps.ai.approvals.create(ctx, approval);

    run = step(
      run,
      'APPROVAL_IF_REQUIRED',
      `Approval ${approval.id} requested — awaiting a human decision.`,
      now,
    );
    run = step(run, 'EXECUTE', 'No execution yet — the action requires approval first.', now);
    run = step(
      run,
      'VERIFY',
      duplicates.length > 0
        ? `Surfaced ${duplicates.length} possible duplicate(s) for the approver to review.`
        : 'No likely duplicates found.',
      now,
    );

    await deps.ai.auditLog.create(
      ctx,
      createAuditLogEntry({
        id: deps.ids.next('audit'),
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        agentRunId: run.id,
        agentName: run.agentName,
        actionType: payload.actionType,
        targetType: 'JiraIssue',
        targetId: input.targetWorkItemId ?? null,
        approvalId: approval.id,
        result: 'SUCCESS',
        detail: 'Approval requested',
        correlationId: run.id,
        now,
      }),
    );
    run = step(run, 'AUDIT', 'Audit log entry written for this proposal.', now);
    run = step(run, 'FOLLOW_UP', 'Waiting for an approver to act.', now);

    run = completeAgentRun(run, {
      result: `Approval ${approval.id} requested for ${payload.actionType}.`,
      now,
      latencyMs: Date.now() - startedAtMs,
    });
    run = await deps.ai.agentRuns.update(ctx, run);

    return { agentRun: run, approval, duplicates };
  } catch (error) {
    const failed = failAgentRun(run, AppError.from(error).message, deps.clock.now());
    await deps.ai.agentRuns.update(ctx, failed);
    throw error;
  }
}

/**
 * A human's decision on a pending approval (§23). Approving immediately
 * executes the write — this is the one user action the exit criteria
 * describes as "human approves → Jira issue actually created."
 */
export async function decideApproval(
  deps: WriteOrchestratorDeps,
  ctx: TenantContext,
  approvalId: string,
  decision: 'APPROVE' | 'REJECT',
): Promise<Approval> {
  authorize(ctx, 'approval.review');

  const approval = await deps.ai.approvals.findById(ctx, approvalId);
  if (approval === null) {
    throw notFoundError(`No approval ${approvalId}`, { code: 'approval.not_found' });
  }

  const now = deps.clock.now();

  if (decision === 'REJECT') {
    const rejected = await deps.ai.approvals.update(ctx, rejectApproval(approval, ctx.userId, now));

    await deps.ai.auditLog.create(
      ctx,
      createAuditLogEntry({
        id: deps.ids.next('audit'),
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        agentRunId: approval.agentRunId,
        agentName: approval.requestedByAgent,
        actionType: approval.actionType,
        targetType: approval.targetType,
        targetId: approval.targetId,
        approvalId: approval.id,
        result: 'DENIED',
        correlationId: approval.agentRunId,
        now,
      }),
    );

    return rejected;
  }

  const approved = await deps.ai.approvals.update(ctx, approveApproval(approval, ctx.userId, now));
  return executeApproval(deps, ctx, approved.id);
}

/**
 * Executes an approved action. Idempotent by construction (§50): if this
 * approval already executed, the cached result is returned and the write is
 * never attempted a second time — the check happens before any external
 * call, not after.
 *
 * Dispatches on `approval.actionType`: the five `jira.*` types execute
 * against `JiraService` (below); `work.createFromDocument`/
 * `work.createFromMeeting`/`work.createFromQaReport` each create a real
 * `WorkItem` instead — separate action families sharing the same generic
 * Approval lifecycle, not special cases bolted onto the Jira path.
 */
export async function executeApproval(
  deps: WriteOrchestratorDeps,
  ctx: TenantContext,
  approvalId: string,
): Promise<Approval> {
  authorize(ctx, 'approval.review');

  const approval = await deps.ai.approvals.findById(ctx, approvalId);
  if (approval === null) {
    throw notFoundError(`No approval ${approvalId}`, { code: 'approval.not_found' });
  }

  if (approval.executedAt !== null) return approval;

  if (approval.status !== 'APPROVED') {
    throw conflictError(`Approval ${approval.id} is not approved`, {
      code: 'approval.not_approved',
      details: { approvalId: approval.id, status: approval.status },
    });
  }

  const now = deps.clock.now();

  const executionResult = await (async () => {
    switch (approval.actionType) {
      case 'work.createFromDocument':
        return executeCreateWorkItemFromDocument(
          deps,
          ctx,
          DocumentWorkItemPayloadSchema.parse(approval.payload),
          now,
        );
      case 'work.createFromMeeting':
        return executeCreateWorkItemFromMeeting(
          deps,
          ctx,
          MeetingWorkItemPayloadSchema.parse(approval.payload),
          now,
        );
      case 'work.createFromQaReport':
        return executeCreateBugFromQaReport(
          deps,
          ctx,
          QaBugReportPayloadSchema.parse(approval.payload),
          now,
        );
      case 'agentJob.completeTask': {
        // §76: resumes the durable runtime's WAITING_APPROVAL job — the
        // same "approving executes immediately" contract every other
        // action type here already has, just resuming a job instead of
        // calling an external API directly. resumeAgentJobForContext is a
        // no-op if the job isn't actually WAITING_APPROVAL, so a retried
        // execution (this function's own idempotency guard already
        // prevents that, but defense in depth) cannot resume it twice.
        const payload = approval.payload as { jobId?: unknown };
        if (typeof payload.jobId !== 'string') {
          throw validationError('agentJob.completeTask approval payload is missing jobId', {
            code: 'agent_job.approval_payload_invalid',
          });
        }
        const job = await resumeAgentJobForContext(deps, ctx, payload.jobId);
        return { jobId: job.id, status: job.status };
      }
      case 'code.proposePullRequest': {
        // §77: the Developer Agent's coding run already provisioned,
        // applied, validated, committed, and pushed the branch before
        // ever requesting this approval (see
        // `coding-run-executor.ts` — a real repository write, just not
        // the *visible*, reviewable one) — approving here resumes the
        // waiting job, which opens the actual pull request. Same
        // resume-via-Approval shape as `agentJob.completeTask` above.
        const payload = approval.payload as { jobId?: unknown };
        if (typeof payload.jobId !== 'string') {
          throw validationError('code.proposePullRequest approval payload is missing jobId', {
            code: 'coding_run.approval_payload_invalid',
          });
        }
        const job = await resumeAgentJobForContext(deps, ctx, payload.jobId);
        return { jobId: job.id, status: job.status };
      }
      default:
        return executeJiraAction(
          deps,
          ctx,
          approval,
          JiraExecutionPayloadSchema.parse(approval.payload),
          now,
        );
    }
  })();

  const executed = await deps.ai.approvals.update(
    ctx,
    markApprovalExecuted(approval, executionResult, now),
  );

  await deps.ai.auditLog.create(
    ctx,
    createAuditLogEntry({
      id: deps.ids.next('audit'),
      organizationId: ctx.organizationId,
      userId: ctx.userId,
      agentRunId: approval.agentRunId,
      agentName: approval.requestedByAgent,
      actionType: approval.actionType,
      targetType: approval.targetType,
      targetId: approval.targetId,
      approvalId: approval.id,
      result: 'SUCCESS',
      detail: 'Executed',
      correlationId: approval.agentRunId,
      now,
    }),
  );

  return executed;
}

async function executeJiraAction(
  deps: WriteOrchestratorDeps,
  ctx: TenantContext,
  approval: Approval,
  payload: JiraExecutionPayload,
  now: Date,
): Promise<unknown> {
  switch (payload.actionType) {
    case 'jira.createIssue': {
      // §82 (Milestone 21): `executeApproval`'s own `executedAt` check
      // (above) is the primary idempotency guard, but it is only
      // persisted *after* this whole function returns — a crash between
      // a successful `createIssue` and that write would leave
      // `executedAt` still null, and a retry would create a second Jira
      // issue. A `JiraIssueSnapshot` already existing for this work item
      // means the real-world action already happened; reuse it instead
      // of calling `createIssue` again. Scoped to `targetId !== null`
      // (a create tied to a `WorkItem`) — a standalone create with no
      // target has no existing record to check against.
      if (approval.targetId !== null) {
        const existingSnapshot = await deps.integrations.jiraIssueSnapshots.findByWorkItemId(
          ctx,
          approval.targetId,
        );
        if (existingSnapshot !== null) {
          return { key: existingSnapshot.jiraKey, url: existingSnapshot.url };
        }
      }

      const createInput: JiraCreateIssueInput = {
        projectKey: payload.projectKey,
        issueType: payload.issueType as JiraIssueType,
        summary: payload.summary,
        description: payload.description ?? null,
      };
      const issue = await deps.jira.createIssue(createInput);

      if (approval.targetId !== null) {
        await deps.integrations.jiraIssueSnapshots.create(
          ctx,
          createJiraIssueSnapshot({
            id: deps.ids.next('snap'),
            organizationId: ctx.organizationId,
            workItemId: approval.targetId,
            jiraIssueId: issue.id,
            jiraKey: issue.key,
            summary: issue.summary,
            status: issue.status,
            url: issue.url,
            now,
          }),
        );

        const workItem = await deps.work.workItems.findById(ctx, approval.targetId);
        if (workItem !== null) {
          const linked = addExternalLink(
            workItem,
            { type: 'JIRA_ISSUE', externalId: issue.key, url: issue.url },
            now,
          );
          if (linked !== workItem) await deps.work.workItems.update(ctx, linked);
        }
      }

      return { key: issue.key, url: issue.url };
    }

    case 'jira.updateIssue': {
      const issue = await deps.jira.updateIssue(payload.key, {
        ...(payload.summary === undefined ? {} : { summary: payload.summary }),
        ...(payload.description === undefined ? {} : { description: payload.description }),
      });
      return { key: issue.key };
    }

    case 'jira.assignIssue':
      await deps.jira.assignIssue(payload.key, payload.accountId);
      return { key: payload.key, accountId: payload.accountId };

    case 'jira.addComment':
      await deps.jira.addComment(payload.key, payload.body);
      return { key: payload.key };

    case 'jira.transitionIssue':
      await deps.jira.transitionIssue(payload.key, payload.transitionId);
      return { key: payload.key, transitionId: payload.transitionId };
  }
}
