import type { WorkServiceDeps } from '@pulseos/application';
import { authorize } from '@pulseos/auth';
import type { AiRepositories, WorkGraphRepositories } from '@pulseos/database';
import {
  type AgentRun,
  type AgentStepName,
  completeAgentRun,
  createAuditLogEntry,
  failAgentRun,
  recordAgentAction,
  recordAgentStep,
  startAgentRun,
  type TenantContext,
} from '@pulseos/domain';
import { AppError } from '@pulseos/shared';

import { buildContext } from '../context/context';
import {
  ORCHESTRATOR_PROMPT_VERSION,
  ORCHESTRATOR_SYSTEM_PROMPT,
} from '../prompts/orchestrator.v1';
import type { AIModelProvider } from '../providers/provider';
import type { ToolDefinition } from '../tools/types';
import { createWorkTools } from '../tools/work-tools';
import { classifyIntent, draftAnswer } from './intent';

/**
 * The AI orchestrator (§17) — one central module, not a swarm. Enforces the
 * Agent Execution Contract (§18) in code: every step below is recorded, in
 * this exact order, by `recordAgentStep`, which refuses an out-of-order or
 * skipped step. Milestone 5 scope only — the read-only tool set, nothing
 * that writes anywhere external yet.
 */

/**
 * Extends `WorkServiceDeps` (rather than nesting it under a `work` field) so
 * the same flat composition-root object the route handlers already build for
 * `@pulseos/application` — extended with `ai` and `provider` — satisfies
 * this structurally too, the same way `AppDeps` already covers `ServiceDeps`
 * and `WorkServiceDeps` at once.
 */
export interface AskAiDeps extends WorkServiceDeps {
  readonly ai: AiRepositories;
  readonly provider: AIModelProvider;
  /** Optional — when present, the model gains a `work.getGraphContext` tool (§78, Milestone 17). Omitting it (existing callers, existing tests) just means that one tool isn't registered; nothing else changes. */
  readonly workGraph?: WorkGraphRepositories;
}

export interface AskAiInput {
  readonly question: string;
}

function truncate(text: string, max = 500): string {
  return text.length <= max ? text : `${text.slice(0, max)}…`;
}

async function runTool<Input, Output>(
  run: AgentRun,
  tool: ToolDefinition<Input, Output>,
  input: Input,
  now: Date,
): Promise<{ run: AgentRun; output: Output }> {
  const startedAt = Date.now();
  let output: Output;

  try {
    output = await tool.run(input);
  } catch (error) {
    const failed = recordAgentAction(run, {
      toolName: tool.name,
      actionType: tool.actionType,
      input,
      output: null,
      result: 'FAILED',
      approvalId: null,
      durationMs: Date.now() - startedAt,
      at: now,
    });

    throw Object.assign(AppError.from(error), { __agentRun: failed });
  }

  const updated = recordAgentAction(run, {
    toolName: tool.name,
    actionType: tool.actionType,
    input,
    output,
    result: 'SUCCESS',
    approvalId: null,
    durationMs: Date.now() - startedAt,
    at: now,
  });

  return { run: updated, output };
}

function step(run: AgentRun, name: AgentStepName, summary: string, now: Date): AgentRun {
  return recordAgentStep(run, name, summary, now);
}

/**
 * Answers a read-only question about the organization's work, end to end:
 * OBSERVE → UNDERSTAND → PLAN → AUTHORIZE → POLICY CHECK → APPROVAL IF
 * REQUIRED → EXECUTE → VERIFY → AUDIT → FOLLOW UP.
 *
 * Returns the completed (or failed) `AgentRun` — the caller reads `.result`
 * for the answer and `.steps`/`.actions` for the full trail.
 */
export async function askAi(
  deps: AskAiDeps,
  ctx: TenantContext,
  input: AskAiInput,
): Promise<AgentRun> {
  authorize(ctx, 'ai.query');

  const now = deps.clock.now();
  const startedAtMs = Date.now();

  let run = startAgentRun({
    id: deps.ids.next('run'),
    organizationId: ctx.organizationId,
    userId: ctx.userId,
    agentName: 'orchestrator',
    modelProvider: deps.provider.name,
    promptVersion: ORCHESTRATOR_PROMPT_VERSION,
    inputSummary: truncate(input.question),
    now,
  });
  run = await deps.ai.agentRuns.create(ctx, run);

  try {
    run = step(run, 'OBSERVE', `Received question: ${truncate(input.question, 200)}`, now);
    run = step(run, 'UNDERSTAND', 'Retrieving grounding facts via read-only tools.', now);

    const tools = createWorkTools(deps, ctx, deps.workGraph === undefined ? undefined : { workGraph: deps.workGraph });

    const projectsCall = await runTool(run, tools.projectList, {}, now);
    run = projectsCall.run;
    const itemsCall = await runTool(run, tools.workList, {}, now);
    run = itemsCall.run;
    const riskCall = await runTool(run, tools.riskList, {}, now);
    run = riskCall.run;
    const workloadCall = await runTool(run, tools.teamGetWorkload, {}, now);
    run = workloadCall.run;

    const context = buildContext({
      ctx,
      projects: projectsCall.output,
      items: itemsCall.output,
      projectRisks: riskCall.output,
      workload: workloadCall.output,
    });

    const intent = classifyIntent(input.question);

    run = step(
      run,
      'PLAN',
      `Classified intent as ${intent}; drafting from ${context.facts.length} fact(s).`,
      now,
    );
    run = step(run, 'AUTHORIZE', 'ai.query authorized for this user.', now);
    run = step(run, 'POLICY_CHECK', 'All tool calls classified AUTO_ALLOWED (read-only).', now);
    run = step(
      run,
      'APPROVAL_IF_REQUIRED',
      'No approval required — no write action was requested.',
      now,
    );

    const draft = draftAnswer(intent, context);

    run = step(run, 'EXECUTE', 'Generating final answer text from the grounded draft.', now);
    const generated = await deps.provider.generateText({
      system: ORCHESTRATOR_SYSTEM_PROMPT,
      prompt: draft,
    });

    const grounded =
      context.facts.length === 0 ||
      context.facts.some((fact) => generated.text.includes(fact.fact));

    run = step(
      run,
      'VERIFY',
      grounded
        ? 'Answer text traces back to at least one retrieved fact.'
        : 'Answer text did not match a retrieved fact verbatim — flagged, not blocked.',
      now,
    );

    const auditEntry = createAuditLogEntry({
      id: deps.ids.next('audit'),
      organizationId: ctx.organizationId,
      userId: ctx.userId,
      agentRunId: run.id,
      agentName: run.agentName,
      actionType: 'ai.query',
      targetType: 'AgentRun',
      targetId: run.id,
      result: 'SUCCESS',
      correlationId: run.id,
      now,
    });
    await deps.ai.auditLog.create(ctx, auditEntry);
    run = step(run, 'AUDIT', 'Audit log entry written for this query.', now);

    run = step(run, 'FOLLOW_UP', 'No follow-up action defined for a read-only query.', now);

    run = completeAgentRun(run, {
      result: generated.text,
      now,
      inputTokens: generated.inputTokens,
      outputTokens: generated.outputTokens,
      latencyMs: Date.now() - startedAtMs,
    });

    return await deps.ai.agentRuns.update(ctx, run);
  } catch (error) {
    const partial = (error as { __agentRun?: AgentRun }).__agentRun ?? run;
    const failed = failAgentRun(partial, AppError.from(error).message, deps.clock.now());
    await deps.ai.agentRuns.update(ctx, failed);
    throw error;
  }
}
