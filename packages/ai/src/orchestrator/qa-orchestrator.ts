import {
  createWorkItemForContext,
  getWorkItem,
  listRequirementsForProject,
  listWorkItems,
} from '@pulseos/application';
import type { WorkServiceDeps } from '@pulseos/application';
import { authorize } from '@pulseos/auth';
import type { AiRepositories, IntegrationRepositories } from '@pulseos/database';
import {
  addExternalLink,
  type AcceptanceCriterion,
  type AgentRun,
  type AgentStepName,
  type Approval,
  completeAgentRun,
  createAuditLogEntry,
  type DuplicateCandidate,
  type DuplicateCandidateSource,
  failAgentRun,
  findDuplicateCandidates,
  recordAgentStep,
  requestApproval,
  type Requirement,
  startAgentRun,
  type TenantContext,
  type WorkItem,
} from '@pulseos/domain';
import type { JiraService } from '@pulseos/integrations-jira';
import { AppError } from '@pulseos/shared';
import { z } from 'zod';

import { classifyAction } from '../policy/action-policy';
import { QA_BUG_PROPOSAL_PROMPT_VERSION, QA_BUG_PROPOSAL_SYSTEM_PROMPT } from '../prompts/qa-bug-proposal.v1';
import {
  QA_TEST_SCENARIOS_PROMPT_VERSION,
  QA_TEST_SCENARIOS_SYSTEM_PROMPT,
} from '../prompts/qa-test-scenarios.v1';
import type { AIModelProvider } from '../providers/provider';
import { type QaBugProposal, QaBugProposalSchema } from '../schemas/qa-bug-proposal';
import { type QaTestScenariosResult, QaTestScenariosResultSchema } from '../schemas/qa-test-scenarios';

/**
 * The QA write path (§18, §22, §35, Milestone 11) — the same shape as
 * `document-orchestrator.ts`/`meeting-orchestrator.ts`, but the structuring
 * step (freeform text -> `QaBugProposal`) happens inline here rather than in
 * a separate worker: there is no upload/async pipeline for a QA report, the
 * tester is waiting on the response in the same request (§35: "without
 * leaving the flow").
 */
export interface QaOrchestratorDeps extends WorkServiceDeps {
  readonly ai: AiRepositories;
  readonly integrations: IntegrationRepositories;
  readonly provider: AIModelProvider;
  /** Only reached when this org has a Jira project mapping — duplicate search stays internal-only otherwise (§27). */
  readonly jira?: JiraService;
}

export const QaBugReportPayloadSchema = z.object({
  actionType: z.literal('work.createFromQaReport'),
  workItemId: z.string(),
  projectId: z.string(),
  title: z.string().min(3),
  description: z.string(),
  stepsToReproduce: z.array(z.string()),
  expectedBehavior: z.string().nullable(),
  actualBehavior: z.string().nullable(),
  severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
  requirementId: z.string().nullable(),
  screenshotDocumentId: z.string().nullable(),
});
export type QaBugReportPayload = z.infer<typeof QaBugReportPayloadSchema>;

function truncate(text: string, max = 200): string {
  return text.length <= max ? text : `${text.slice(0, max)}…`;
}

function step(run: AgentRun, name: AgentStepName, summary: string, now: Date): AgentRun {
  return recordAgentStep(run, name, summary, now);
}

/**
 * The honest floor for both providers: keyword-derived severity and
 * newline-split steps, invents nothing else. The mock provider validates
 * this straight through (`MockAIModelProvider`'s doc comment); a real
 * provider refines it using the fuller prompt built around it.
 */
function buildDeterministicBugDraft(failureDescription: string, workItem: WorkItem): QaBugProposal {
  const trimmed = failureDescription.trim();
  const lines = trimmed
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  const severity = /\b(crash|data loss|critical|down|unusable)\b/i.test(trimmed)
    ? 'CRITICAL'
    : /\b(minor|cosmetic|typo|small)\b/i.test(trimmed)
      ? 'LOW'
      : /\b(major|blocks?|broken|fails?)\b/i.test(trimmed)
        ? 'HIGH'
        : 'MEDIUM';

  return {
    title: `${workItem.title}: ${truncate(lines[0] ?? trimmed, 100)}`,
    description: trimmed,
    stepsToReproduce: lines.length > 1 ? lines : [trimmed],
    expectedBehavior: null,
    actualBehavior: null,
    severity,
    confidence: 0.4,
  };
}

function buildBugPrompt(workItem: WorkItem, failureDescription: string, draft: QaBugProposal): string {
  return [
    `Task under test: ${workItem.title}`,
    workItem.description === null ? '' : `Task description: ${workItem.description}`,
    '',
    'Tester\'s report of the failure:',
    failureDescription,
    '',
    "Deterministic draft (a starting point — refine it using the report above, but don't invent content it doesn't support):",
    JSON.stringify(draft),
  ]
    .filter((line) => line.length > 0)
    .join('\n');
}

export interface ProposeBugFromQaReportInput {
  readonly workItemId: string;
  readonly projectId: string;
  readonly failureDescription: string;
  readonly requirementId?: string | null;
  readonly screenshotDocumentId?: string | null;
}

export interface ProposeBugFromQaReportResult {
  readonly agentRun: AgentRun;
  readonly approval: Approval;
  readonly proposal: QaBugProposal;
  readonly duplicates: readonly DuplicateCandidate[];
}

/**
 * Structures a tester's plain-language failure report into a bug proposal,
 * checks it for duplicates (§27: internal work items, and the mapped Jira
 * project when one exists), and requests one `Approval` — never creates the
 * `WorkItem` directly (that happens in `executeCreateBugFromQaReport`, only
 * once a PM/Manager/Owner approves it).
 */
export async function proposeBugFromQaReport(
  deps: QaOrchestratorDeps,
  ctx: TenantContext,
  input: ProposeBugFromQaReportInput,
): Promise<ProposeBugFromQaReportResult> {
  // `work.create`, not `ai.execute` — every other AI-execute propose flow
  // (Jira/document/meeting) is an administrative action restricted to
  // PM/Manager/Owner, but reporting a bug from a failed test is QA's normal
  // job (§35), and `work.create` is the permission the matrix already grants
  // them for it. `ai.execute` would either block QA entirely or hand them
  // every other AI-execute action too.
  authorize(ctx, 'work.create');

  const workItem = await getWorkItem(deps, ctx, input.workItemId);

  const now = deps.clock.now();
  const startedAtMs = Date.now();

  let run = startAgentRun({
    id: deps.ids.next('run'),
    organizationId: ctx.organizationId,
    userId: ctx.userId,
    agentName: 'qa-bug-proposal',
    modelProvider: deps.provider.name,
    promptVersion: QA_BUG_PROPOSAL_PROMPT_VERSION,
    inputSummary: truncate(input.failureDescription),
    now,
  });
  run = await deps.ai.agentRuns.create(ctx, run);

  try {
    run = step(run, 'OBSERVE', `Tester reported a failure on "${workItem.title}".`, now);
    run = step(run, 'UNDERSTAND', truncate(input.failureDescription), now);

    const draft = buildDeterministicBugDraft(input.failureDescription, workItem);

    run = step(run, 'PLAN', 'Structuring the report into a bug proposal.', now);
    run = step(run, 'AUTHORIZE', 'ai.execute authorized for this user.', now);

    const proposal = await deps.provider.generateStructured({
      system: QA_BUG_PROPOSAL_SYSTEM_PROMPT,
      prompt: buildBugPrompt(workItem, input.failureDescription, draft),
      schema: QaBugProposalSchema,
      schemaName: 'QaBugProposal',
    });

    const mapping = await deps.integrations.jiraProjectMappings.findByProjectId(ctx, input.projectId);
    const [internalItems, jiraMatches] = await Promise.all([
      listWorkItems(deps, ctx, { projectId: input.projectId }),
      mapping !== null && deps.jira !== undefined
        ? deps.jira.searchIssues({ projectKey: mapping.jiraProjectKey, text: proposal.title })
        : Promise.resolve([]),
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
    const duplicates = findDuplicateCandidates(proposal.title, candidates);

    const decision = classifyAction('work.createFromQaReport');
    run = step(run, 'POLICY_CHECK', `work.createFromQaReport classified ${decision}.`, now);

    const payload: QaBugReportPayload = {
      actionType: 'work.createFromQaReport',
      workItemId: input.workItemId,
      projectId: input.projectId,
      title: proposal.title,
      description: proposal.description,
      stepsToReproduce: proposal.stepsToReproduce,
      expectedBehavior: proposal.expectedBehavior,
      actualBehavior: proposal.actualBehavior,
      severity: proposal.severity,
      requirementId: input.requirementId ?? null,
      screenshotDocumentId: input.screenshotDocumentId ?? null,
    };

    let approval = requestApproval({
      id: deps.ids.next('appr'),
      organizationId: ctx.organizationId,
      actionType: 'work.createFromQaReport',
      requestedByAgent: run.agentName,
      agentRunId: run.id,
      targetType: 'WorkItem',
      targetId: input.workItemId,
      payload,
      now,
    });
    approval = await deps.ai.approvals.create(ctx, approval);

    run = step(
      run,
      'APPROVAL_IF_REQUIRED',
      `Approval ${approval.id} requested — awaiting a human decision.`,
      now,
    );
    run = step(run, 'EXECUTE', 'No bug WorkItem created yet — approval required first.', now);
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
        actionType: 'work.createFromQaReport',
        targetType: 'WorkItem',
        targetId: input.workItemId,
        approvalId: approval.id,
        result: 'SUCCESS',
        detail: 'Approval requested',
        correlationId: run.id,
        now,
      }),
    );
    run = step(run, 'AUDIT', 'Audit log entry written for this proposal.', now);
    run = step(run, 'FOLLOW_UP', 'Waiting for an approver to review the proposal.', now);

    run = completeAgentRun(run, {
      result: `Approval ${approval.id} requested for a ${proposal.severity} bug.`,
      now,
      latencyMs: Date.now() - startedAtMs,
    });
    run = await deps.ai.agentRuns.update(ctx, run);

    return { agentRun: run, approval, proposal, duplicates };
  } catch (error) {
    const failed = failAgentRun(run, AppError.from(error).message, deps.clock.now());
    await deps.ai.agentRuns.update(ctx, failed);
    throw error;
  }
}

/**
 * Executes an approved `work.createFromQaReport` action — called from
 * `write-orchestrator.ts`'s `executeApproval`, which owns the idempotency
 * guard (checked before this is ever reached, same as every other action
 * family sharing the generic `Approval` lifecycle).
 */
export async function executeCreateBugFromQaReport(
  deps: WorkServiceDeps,
  ctx: TenantContext,
  payload: QaBugReportPayload,
  now: Date,
): Promise<unknown> {
  const description = [
    payload.description,
    '',
    'Steps to reproduce:',
    ...payload.stepsToReproduce.map((step, index) => `${index + 1}. ${step}`),
    payload.expectedBehavior === null ? '' : `\nExpected: ${payload.expectedBehavior}`,
    payload.actualBehavior === null ? '' : `Actual: ${payload.actualBehavior}`,
  ]
    .filter((line) => line.length > 0)
    .join('\n');

  const bug = await createWorkItemForContext(deps, ctx, {
    projectId: payload.projectId,
    type: 'BUG',
    title: payload.title,
    description,
    priority: payload.severity,
    source: 'QA',
  });

  let linked = addExternalLink(
    bug,
    { type: 'WORK_ITEM', externalId: payload.workItemId, url: null },
    now,
  );
  if (payload.requirementId !== null) {
    linked = addExternalLink(linked, { type: 'REQUIREMENT', externalId: payload.requirementId, url: null }, now);
  }
  if (payload.screenshotDocumentId !== null) {
    linked = addExternalLink(
      linked,
      { type: 'DOCUMENT', externalId: payload.screenshotDocumentId, url: null },
      now,
    );
  }
  if (linked !== bug) await deps.work.workItems.update(ctx, linked);

  return { workItemId: bug.id };
}

export interface QaTaskContext {
  readonly workItem: WorkItem;
  readonly requirements: readonly Requirement[];
}

function acceptanceCriteriaLines(requirements: readonly Requirement[]): readonly AcceptanceCriterion[] {
  return requirements.flatMap((requirement) => requirement.acceptanceCriteria);
}

/** The honest floor: one scenario per acceptance criterion, invents nothing beyond their text. */
function buildDeterministicScenarioDraft(context: QaTaskContext): QaTestScenariosResult {
  const criteria = acceptanceCriteriaLines(context.requirements);

  if (criteria.length === 0) {
    return {
      scenarios: [
        {
          title: `Verify: ${context.workItem.title}`,
          steps: ['Perform the action described in the task.', 'Observe the result.'],
          expectedResult: context.workItem.description ?? context.workItem.title,
        },
      ],
    };
  }

  return {
    scenarios: criteria.slice(0, 10).map((criterion) => ({
      title: `Verify: ${truncate(criterion.text, 80)}`,
      steps: ['Navigate to the relevant part of the feature.', 'Perform the action the criterion describes.'],
      expectedResult: criterion.text,
    })),
  };
}

function buildScenarioPrompt(context: QaTaskContext, draft: QaTestScenariosResult): string {
  return [
    `Task: ${context.workItem.title}`,
    context.workItem.description === null ? '' : `Description: ${context.workItem.description}`,
    context.requirements.length === 0
      ? 'No requirements are linked to this project yet.'
      : `Acceptance criteria:\n${acceptanceCriteriaLines(context.requirements)
          .map((criterion) => `- ${criterion.text}`)
          .join('\n')}`,
    '',
    "Deterministic draft (a starting point — refine it, but don't invent content it doesn't support):",
    JSON.stringify(draft),
  ]
    .filter((line) => line.length > 0)
    .join('\n');
}

export interface SuggestTestScenariosResult {
  readonly agentRun: AgentRun;
  readonly scenarios: QaTestScenariosResult;
}

/**
 * Read-only (§35, §22 `AUTO_ALLOWED`) — suggests test scenarios from the
 * work item and its project's requirements. Writes nothing; QA remains the
 * decision-maker on what to actually test.
 */
export async function suggestTestScenarios(
  deps: QaOrchestratorDeps,
  ctx: TenantContext,
  workItemId: string,
): Promise<SuggestTestScenariosResult> {
  authorize(ctx, 'ai.query');

  const now = deps.clock.now();
  const startedAtMs = Date.now();

  const workItem = await getWorkItem(deps, ctx, workItemId);
  const requirements = await listRequirementsForProject(deps, ctx, workItem.projectId);
  const context: QaTaskContext = { workItem, requirements };

  let run = startAgentRun({
    id: deps.ids.next('run'),
    organizationId: ctx.organizationId,
    userId: ctx.userId,
    agentName: 'qa-test-scenarios',
    modelProvider: deps.provider.name,
    promptVersion: QA_TEST_SCENARIOS_PROMPT_VERSION,
    inputSummary: truncate(workItem.title),
    now,
  });
  run = await deps.ai.agentRuns.create(ctx, run);

  try {
    run = step(run, 'OBSERVE', `Suggesting test scenarios for "${workItem.title}".`, now);
    run = step(
      run,
      'UNDERSTAND',
      `${requirements.length} requirement(s) with acceptance criteria available.`,
      now,
    );

    const draft = buildDeterministicScenarioDraft(context);

    run = step(run, 'PLAN', 'Drafting scenarios from acceptance criteria.', now);
    run = step(run, 'AUTHORIZE', 'ai.query authorized for this user.', now);

    const decision = classifyAction('qa.suggestTestScenarios');
    run = step(run, 'POLICY_CHECK', `qa.suggestTestScenarios classified ${decision}.`, now);
    run = step(run, 'APPROVAL_IF_REQUIRED', 'No approval required — suggestions only.', now);

    const scenarios = await deps.provider.generateStructured({
      system: QA_TEST_SCENARIOS_SYSTEM_PROMPT,
      prompt: buildScenarioPrompt(context, draft),
      schema: QaTestScenariosResultSchema,
      schemaName: 'QaTestScenariosResult',
    });

    run = step(run, 'EXECUTE', `Generated ${scenarios.scenarios.length} scenario(s).`, now);
    run = step(run, 'VERIFY', 'Scenarios derive only from the task and its acceptance criteria.', now);

    await deps.ai.auditLog.create(
      ctx,
      createAuditLogEntry({
        id: deps.ids.next('audit'),
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        agentRunId: run.id,
        agentName: run.agentName,
        actionType: 'qa.suggestTestScenarios',
        targetType: 'WorkItem',
        targetId: workItemId,
        result: 'SUCCESS',
        correlationId: run.id,
        now,
      }),
    );
    run = step(run, 'AUDIT', 'Audit log entry written for this suggestion.', now);
    run = step(run, 'FOLLOW_UP', 'QA reviews and decides which scenarios to run.', now);

    run = completeAgentRun(run, {
      result: `Suggested ${scenarios.scenarios.length} test scenario(s).`,
      now,
      latencyMs: Date.now() - startedAtMs,
    });
    run = await deps.ai.agentRuns.update(ctx, run);

    return { agentRun: run, scenarios };
  } catch (error) {
    const failed = failAgentRun(run, AppError.from(error).message, deps.clock.now());
    await deps.ai.agentRuns.update(ctx, failed);
    throw error;
  }
}
