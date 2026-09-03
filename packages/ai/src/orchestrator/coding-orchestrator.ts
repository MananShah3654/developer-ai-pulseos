import { enqueueAgentJobForContext } from '@pulseos/application';
import type { AgentJobServiceDeps } from '@pulseos/application';
import { authorize } from '@pulseos/auth';
import type {
  AgentJobRepository,
  AgentRepositories,
  AiRepositories,
  CodingRunRepository,
  GitHubRepositories,
  WorkRepositories,
} from '@pulseos/database';
import {
  type AgentRun,
  type AgentStepName,
  attachAgentJob,
  completeAgentRun,
  type CodingRun,
  createAuditLogEntry,
  createCodingRun,
  failAgentRun,
  recordAgentStep,
  startAgentRun,
  type TenantContext,
  type WorkItem,
} from '@pulseos/domain';
import { AppError, conflictError, notFoundError } from '@pulseos/shared';

import {
  CODE_CHANGE_PLAN_PROMPT_VERSION,
  CODE_CHANGE_PLAN_SYSTEM_PROMPT,
} from '../prompts/code-change-plan.v1';
import type { AIModelProvider } from '../providers/provider';
import { type CodeChangePlan, CodeChangePlanSchema } from '../schemas/code-change-plan';

/**
 * Developer Agent assignment (§77, Milestone 16) — a manager assigns an
 * `ACTIVE` employee to a `WorkItem` for a specific connected repository.
 * This function does the entire *proposal* half in one authorized call:
 * validates the assignment, drafts a small grounded code change (the same
 * honest-floor-then-`generateStructured`-refine shape every orchestrator
 * here uses), and enqueues the durable job that will actually apply it —
 * "PulseOS supervises an existing coding runtime rather than building a
 * coding model" (the milestone's own framing), so nothing here writes to a
 * real workspace; `workers/event-processing/src/coding-run-executor.ts`
 * does, deterministically, from the plan this call already produced and
 * stored on the job.
 *
 * The plan is generated here — under the real, authorized caller's
 * `TenantContext` — rather than inside the executor, which later runs
 * under the durable runtime's `systemContextForJob` (deliberately
 * zero-permission, §76). Generating it here means the executor never
 * needs to call an `authorize()`-gated function at all, the same pattern
 * `executePlannedTask` already established.
 *
 * No real repository content is given to the model — the workspace this
 * plan targets doesn't exist yet (provisioning happens after this
 * returns). A real implementation would need read-only repository context
 * first; out of this milestone's vertical-slice scope, documented in
 * architecture §77 as explicitly not done.
 */
export interface CodingOrchestratorDeps extends AgentJobServiceDeps {
  readonly work: WorkRepositories;
  readonly github: GitHubRepositories;
  readonly agents: AgentRepositories;
  readonly ai: AiRepositories;
  readonly codingRuns: CodingRunRepository;
  readonly agentJobs: AgentJobRepository;
  readonly provider: AIModelProvider;
}

function truncate(text: string, max = 200): string {
  return text.length <= max ? text : `${text.slice(0, max)}…`;
}

function step(run: AgentRun, name: AgentStepName, summary: string, at: Date): AgentRun {
  return recordAgentStep(run, name, summary, at);
}

/** The honest floor: a task-tracking note, no invented feature code. */
function buildDeterministicDraft(workItem: WorkItem): CodeChangePlan {
  const path = `docs/developer-agent/${workItem.id}.md`;

  return {
    files: [
      {
        path,
        content: `# ${workItem.title}\n\n${workItem.description ?? 'No description provided.'}\n`,
        changeType: 'ADDED',
      },
    ],
    commitMessage: `docs: track "${workItem.title}" (${workItem.id})`,
    summary: `Draft change for "${workItem.title}" — a Developer Agent starting point.`,
    risks: ['This deterministic draft has not inspected the target repository.'],
  };
}

function buildPrompt(workItem: WorkItem, draft: CodeChangePlan): string {
  return [
    `Work item: ${workItem.title}`,
    `Description: ${workItem.description ?? '(none)'}`,
    `Type: ${workItem.type}, Priority: ${workItem.priority}`,
    '',
    "Deterministic draft (a starting point — refine it using the work item above, but don't invent content it doesn't support):",
    JSON.stringify(draft),
  ].join('\n');
}

const ACTIVE_STATUSES = ['PENDING', 'PROVISIONING', 'RUNNING', 'AWAITING_APPROVAL'] as const;

export interface StartCodingAssignmentInput {
  readonly workItemId: string;
  readonly agentDefinitionId: string;
  /** The org-connected `GitHubRepository.id` this assignment targets — never a free-text repo name, so an unauthorized repository is refused by a tenant-scoped lookup, not a policy the caller could bypass. */
  readonly repositoryId: string;
}

export interface StartCodingAssignmentResult {
  readonly agentRun: AgentRun;
  readonly codingRun: CodingRun;
  readonly plan: CodeChangePlan;
}

export async function startCodingAssignment(
  deps: CodingOrchestratorDeps,
  ctx: TenantContext,
  input: StartCodingAssignmentInput,
): Promise<StartCodingAssignmentResult> {
  authorize(ctx, 'agent.manage');
  authorize(ctx, 'work.assign');

  const workItem = await deps.work.workItems.findById(ctx, input.workItemId);
  if (workItem === null) {
    throw notFoundError(`Work item ${input.workItemId} not found`, { code: 'coding_run.work_item_not_found' });
  }

  const repository = await deps.github.repositories.findById(ctx, input.repositoryId);
  if (repository === null) {
    throw notFoundError(`Repository ${input.repositoryId} is not connected to this organization`, {
      code: 'coding_run.repository_not_connected',
    });
  }

  const agentDefinition = await deps.agents.agentDefinitions.findById(ctx, input.agentDefinitionId);
  if (agentDefinition === null || agentDefinition.status !== 'ACTIVE') {
    throw conflictError(`Agent ${input.agentDefinitionId} is not an active employee`, {
      code: 'coding_run.agent_not_active',
    });
  }

  const existingRuns = await deps.codingRuns.listByWorkItem(ctx, input.workItemId);
  const alreadyActive = existingRuns.some((run) => (ACTIVE_STATUSES as readonly string[]).includes(run.status));
  if (alreadyActive) {
    throw conflictError(`Work item ${input.workItemId} already has an active coding run`, {
      code: 'coding_run.already_active',
    });
  }

  const now = deps.clock.now();
  const startedAtMs = Date.now();

  let run = startAgentRun({
    id: deps.ids.next('run'),
    organizationId: ctx.organizationId,
    userId: ctx.userId,
    agentName: agentDefinition.name,
    modelProvider: deps.provider.name,
    promptVersion: CODE_CHANGE_PLAN_PROMPT_VERSION,
    inputSummary: truncate(workItem.title),
    now,
  });
  run = await deps.ai.agentRuns.create(ctx, run);

  try {
    run = step(run, 'OBSERVE', `Planning an implementation for "${workItem.title}".`, now);
    run = step(run, 'UNDERSTAND', `Work item type ${workItem.type}, priority ${workItem.priority}.`, now);

    const draft = buildDeterministicDraft(workItem);
    run = step(run, 'PLAN', 'Drafting a small, grounded code change.', now);
    run = step(run, 'AUTHORIZE', 'agent.manage and work.assign authorized for this user.', now);
    run = step(run, 'POLICY_CHECK', 'Proposing is AUTO_ALLOWED — the PR itself requires approval.', now);
    run = step(run, 'APPROVAL_IF_REQUIRED', 'No approval required to start — only to open the pull request.', now);

    const plan = await deps.provider.generateStructured({
      system: CODE_CHANGE_PLAN_SYSTEM_PROMPT,
      prompt: buildPrompt(workItem, draft),
      schema: CodeChangePlanSchema,
      schemaName: 'CodeChangePlan',
    });

    run = step(run, 'EXECUTE', `Proposed ${plan.files.length} file change(s).`, now);
    run = step(run, 'VERIFY', 'Plan validated against the schema; no repository written yet.', now);

    const runId = deps.ids.next('coderun');
    const branchName = `pulseos/agent/${runId}`;

    let codingRun = createCodingRun({
      id: runId,
      organizationId: ctx.organizationId,
      workItemId: workItem.id,
      agentDefinitionId: agentDefinition.id,
      repositoryId: repository.id,
      branchName,
      baseBranch: repository.defaultBranch,
      createdByUserId: ctx.userId,
      now,
    });
    codingRun = await deps.codingRuns.create(ctx, codingRun);

    const job = await enqueueAgentJobForContext(deps, ctx, {
      jobType: 'codingAssignment.execute',
      payload: {
        codingRunId: codingRun.id,
        workItemId: workItem.id,
        agentDefinitionId: agentDefinition.id,
        repositoryId: repository.id,
        agentRunId: run.id,
        codePlan: plan,
      },
      idempotencyKey: `codingRun:${codingRun.id}`,
      correlationId: workItem.id,
    });

    codingRun = attachAgentJob(codingRun, job.id, deps.clock.now());
    codingRun = await deps.codingRuns.update(ctx, codingRun);

    await deps.ai.auditLog.create(
      ctx,
      createAuditLogEntry({
        id: deps.ids.next('audit'),
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        agentRunId: run.id,
        agentName: run.agentName,
        actionType: 'code.proposePlan',
        targetType: 'WorkItem',
        targetId: workItem.id,
        result: 'SUCCESS',
        detail: `Proposed a ${plan.files.length}-file change and started coding run ${codingRun.id}: ${plan.summary}`,
        correlationId: run.id,
        now,
      }),
    );
    run = step(run, 'AUDIT', 'Audit log entry written for this plan.', now);
    run = step(run, 'FOLLOW_UP', 'Handed to the durable runtime to apply and validate.', now);

    run = completeAgentRun(run, {
      result: `Proposed ${plan.files.length} file change(s) for "${workItem.title}"`,
      now,
      latencyMs: Date.now() - startedAtMs,
    });
    run = await deps.ai.agentRuns.update(ctx, run);

    return { agentRun: run, codingRun, plan };
  } catch (error) {
    const failed = failAgentRun(run, AppError.from(error).message, deps.clock.now());
    await deps.ai.agentRuns.update(ctx, failed);
    throw error;
  }
}
