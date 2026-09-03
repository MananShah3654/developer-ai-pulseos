import {
  completeAgentRun,
  createAuditLogEntry,
  requestApproval,
  startAgentRun,
  transitionWorkItem,
} from '@pulseos/domain';

import type { AgentJobExecutor, AgentJobRuntimeDeps, ExecutorOutcome } from './agent-job-runtime';

export const PLANNED_TASK_JOB_TYPE = 'plannedTask.execute';

/**
 * The one registered executor Milestone 15 ships (§76) — runs an approved
 * `PlannedTask` (Milestone 14's leftover: a plan a human approved, that
 * has never actually executed). Moves the linked `WorkItem` to
 * `IN_PROGRESS`, requests a real `Approval` if the task's assigned skill
 * requires one and waits for it, then moves the `WorkItem` to `DONE` and
 * writes a real audit entry. No new external system is invented to
 * demonstrate against — this reuses the same `WorkItem`/`Approval`/audit
 * machinery every other write path here already uses.
 *
 * Checkpoint-based resumption is real but scoped to this executor's own
 * phases, not a generic mid-function replay framework: each phase checks
 * whether its own checkpoint already exists before repeating its work, so
 * a lease reclaimed after a crash resumes from the last completed phase
 * rather than redoing it.
 */
export const executePlannedTask: AgentJobExecutor = async (deps: AgentJobRuntimeDeps, { job, ctx, checkpoint }) => {
  const plannedTaskId = job.payload['plannedTaskId'];
  const taskPlanId = job.payload['taskPlanId'];

  if (typeof plannedTaskId !== 'string' || typeof taskPlanId !== 'string') {
    return failed('Missing plannedTaskId/taskPlanId in job payload', false);
  }

  const plan = await deps.goals.taskPlans.findById(ctx, taskPlanId);
  const task = plan?.tasks.find((candidate) => candidate.id === plannedTaskId);

  if (plan === null || task === undefined || task.workItemId === null) {
    return failed(`Planned task ${plannedTaskId} has no linked WorkItem to execute`, false);
  }

  let agentRunId = job.agentRunId;
  if (agentRunId === null) {
    const run = startAgentRun({
      id: deps.ids.next('run'),
      organizationId: ctx.organizationId,
      userId: ctx.userId,
      agentName: 'agent-job-runtime',
      modelProvider: 'deterministic',
      promptVersion: 'plannedTask.execute.v1',
      inputSummary: `Executing planned task "${task.title}"`,
      now: deps.clock.now(),
    });
    const created = await deps.ai.agentRuns.create(ctx, run);
    agentRunId = created.id;
    await checkpoint('agent-run-started', { agentRunId }, { agentRunId });
  }

  if (!job.checkpoints.some((checkpointEntry) => checkpointEntry.label === 'work-item-in-progress')) {
    let workItem = await deps.work.workItems.findById(ctx, task.workItemId);
    if (workItem === null) return failed(`WorkItem ${task.workItemId} not found`, false);

    // A freshly-created WorkItem starts BACKLOG; the transition table only
    // allows BACKLOG -> TODO -> IN_PROGRESS, never straight to IN_PROGRESS.
    if (workItem.status === 'BACKLOG') {
      workItem = await deps.work.workItems.update(ctx, transitionWorkItem(workItem, 'TODO', deps.clock.now()));
    }
    if (workItem.status === 'TODO') {
      await deps.work.workItems.update(ctx, transitionWorkItem(workItem, 'IN_PROGRESS', deps.clock.now()));
    }
    await checkpoint('work-item-in-progress', { workItemId: task.workItemId });
  }

  const approvalCheckpoint = job.checkpoints.find((checkpointEntry) => checkpointEntry.label === 'approval-requested');

  if (approvalCheckpoint !== undefined) {
    const approvalId = String(approvalCheckpoint.data['approvalId']);
    const approval = await deps.ai.approvals.findById(ctx, approvalId);

    if (approval === null || approval.status !== 'APPROVED') {
      return { kind: 'WAITING_APPROVAL', approvalId };
    }
  } else if (task.requiredSkillNames.length > 0) {
    const skills = await deps.agents.skillDefinitions.listByOrganization(ctx);
    const needsApproval = task.requiredSkillNames.some((name) => {
      const skill = skills.find((candidate) => candidate.name.toLowerCase() === name.toLowerCase());
      return skill?.approvalPolicy === 'REQUIRES_APPROVAL';
    });

    if (needsApproval) {
      let approval = requestApproval({
        id: deps.ids.next('appr'),
        organizationId: ctx.organizationId,
        actionType: 'agentJob.completeTask',
        requestedByAgent: 'agent-job-runtime',
        agentRunId,
        targetType: 'WorkItem',
        targetId: task.workItemId,
        payload: { plannedTaskId, taskPlanId, jobId: job.id },
        now: deps.clock.now(),
      });
      approval = await deps.ai.approvals.create(ctx, approval);
      await checkpoint('approval-requested', { approvalId: approval.id });

      return { kind: 'WAITING_APPROVAL', approvalId: approval.id };
    }
  }

  const workItem = await deps.work.workItems.findById(ctx, task.workItemId);
  if (workItem === null) return failed(`WorkItem ${task.workItemId} not found`, false);

  // IN_REVIEW, not DONE — IN_PROGRESS has no legal direct transition to
  // DONE anyway (the real path runs through review/QA), and it would be
  // presumptuous for an AI-completed task to claim DONE on its own: a
  // human reviewing the AI's work is exactly the oversight §22 asks for,
  // the same reason Milestone 11 QA exists at all.
  if (workItem.status === 'IN_PROGRESS') {
    await deps.work.workItems.update(ctx, transitionWorkItem(workItem, 'IN_REVIEW', deps.clock.now()));
  }

  await deps.ai.auditLog.create(
    ctx,
    createAuditLogEntry({
      id: deps.ids.next('audit'),
      organizationId: ctx.organizationId,
      agentRunId,
      agentName: 'agent-job-runtime',
      actionType: 'agentJob.completeTask',
      targetType: 'WorkItem',
      targetId: task.workItemId,
      result: 'SUCCESS',
      detail: `Planned task "${task.title}" completed by the durable runtime`,
      correlationId: job.correlationId,
      now: deps.clock.now(),
    }),
  );

  const run = await deps.ai.agentRuns.findById(ctx, agentRunId);
  if (run !== null && run.status === 'RUNNING') {
    await deps.ai.agentRuns.update(
      ctx,
      completeAgentRun(run, { result: `Completed planned task "${task.title}"`, now: deps.clock.now() }),
    );
  }

  return { kind: 'SUCCEEDED', result: { workItemId: task.workItemId } };
};

function failed(errorMessage: string, retryable: boolean): ExecutorOutcome {
  return { kind: 'FAILED', errorMessage, retryable };
}
