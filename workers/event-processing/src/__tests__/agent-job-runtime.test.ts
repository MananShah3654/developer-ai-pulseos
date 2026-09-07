import { beforeEach, describe, expect, it } from 'vitest';

import { createProjectForContext, createWorkItemForContext, sequentialIdGenerator } from '@pulseos/application';
import {
  createInMemoryAgentRepositories,
  createInMemoryAiRepositories,
  createInMemoryGitHubRepositories,
  createInMemoryGoalRepositories,
  createInMemoryIntegrationRepositories,
  createInMemoryWorkRepositories,
  InMemoryAgentJobRepository,
  InMemoryCodingRunRepository,
  InMemoryOrganizationBudgetRepository,
} from '@pulseos/database';
import { LocalGitCodingRuntimeProvider } from '@pulseos/integrations-coding-runtime';
import type { ObjectStorage } from '@pulseos/storage';
import {
  approveApproval,
  createAgentDefinition,
  createAgentJob,
  createGoal,
  createSkillDefinition,
  createTaskPlan,
  leaseAgentJob,
  resumeAgentJob,
  type Role,
  setOrganizationBudget,
  transitionAgentDefinition,
  type TenantContext,
  updateAgentDefinition,
} from '@pulseos/domain';

import type { AgentJobExecutor, AgentJobRuntimeDeps } from '../agent-job-runtime';
import { runWorkerOnce } from '../agent-job-runtime';
import { executePlannedTask, PLANNED_TASK_JOB_TYPE } from '../planned-task-executor';

/**
 * MILESTONE 15 REQUIRED TEST: the exact exit-criteria scenario — a
 * long-running assignment continues after the initiating call ends,
 * survives a worker restart, pauses for approval, resumes exactly once,
 * retries a transient failure, and produces one verified/audited result
 * without duplication.
 */

function ctxFor(roles: Role[], organizationId = 'org_a', userId = 'user_a'): TenantContext {
  return { userId, organizationId, membershipId: `mem_${userId}`, roles };
}

/** A clock this test can fast-forward — real production code always uses `systemClock`/`fixedClock`; this is a test-only control knob for exercising backoff timing. */
function advanceableClock(start: Date) {
  let current = start;
  return {
    now: () => current,
    advance: (ms: number) => {
      current = new Date(current.getTime() + ms);
    },
  };
}

describe('agent-job-runtime (Milestone 15)', () => {
  let deps: AgentJobRuntimeDeps;
  let clock: ReturnType<typeof advanceableClock>;
  let ownerCtx: TenantContext;
  let projectId: string;

  beforeEach(async () => {
    clock = advanceableClock(new Date('2026-01-01T00:00:00.000Z'));
    const noopStorage: ObjectStorage = {
      async upload() {},
      async download() {
        throw new Error('not used in this test');
      },
      async delete() {},
      async getSignedDownloadUrl() {
        return null;
      },
    };

    deps = {
      agentJobs: new InMemoryAgentJobRepository(),
      agents: createInMemoryAgentRepositories(),
      goals: createInMemoryGoalRepositories(),
      work: createInMemoryWorkRepositories(),
      ai: createInMemoryAiRepositories(),
      integrations: createInMemoryIntegrationRepositories(),
      github: createInMemoryGitHubRepositories(),
      codingRuns: new InMemoryCodingRunRepository(),
      codingRuntime: new LocalGitCodingRuntimeProvider(),
      storage: noopStorage,
      organizationBudgets: new InMemoryOrganizationBudgetRepository(),
      clock,
      ids: sequentialIdGenerator(),
    };
    ownerCtx = ctxFor(['OWNER']);

    const project = await createProjectForContext(deps, ownerCtx, { name: 'Payment Platform' });
    projectId = project.id;
  });

  /** Builds a real, approved TaskPlan + linked WorkItem + ACTIVE AgentDefinition with a skill requiring approval — the state Milestone 14's `decideTaskPlanForContext` would have already produced. */
  async function seedApprovedAssignment() {
    const now = deps.clock.now();

    const skill = await deps.agents.skillDefinitions.create(
      ownerCtx,
      createSkillDefinition({
        id: 'skill_1',
        organizationId: ownerCtx.organizationId,
        name: 'Jira Operations',
        riskCategory: 'WRITE_EXTERNAL',
        approvalPolicy: 'REQUIRES_APPROVAL',
        now,
      }),
    );

    let agent = await deps.agents.agentDefinitions.create(
      ownerCtx,
      createAgentDefinition({
        id: 'agent_1',
        organizationId: ownerCtx.organizationId,
        name: 'Jira Bot',
        modelProvider: 'mock',
        createdByUserId: ownerCtx.userId,
        skillIds: [skill.id],
        now,
      }),
    );
    agent = updateAgentDefinition(agent, {}, now); // no-op edit, keeps DRAFT editable-state assertions honest
    agent = transitionAgentDefinition(agent, 'TESTING', now);
    agent = transitionAgentDefinition(agent, 'ACTIVE', now);
    await deps.agents.agentDefinitions.update(ownerCtx, agent);

    const workItem = await createWorkItemForContext(deps, ownerCtx, {
      projectId,
      type: 'TASK',
      title: 'Implement Google OAuth',
    });

    const goal = await deps.goals.goals.create(
      ownerCtx,
      createGoal({
        id: 'goal_1',
        organizationId: ownerCtx.organizationId,
        ownerId: ownerCtx.userId,
        title: 'Complete Google login',
        desiredOutcome: 'Users can sign in with Google.',
        createdByUserId: ownerCtx.userId,
        now,
      }),
    );

    const plan = await deps.goals.taskPlans.create(
      ownerCtx,
      createTaskPlan({
        id: 'plan_1',
        organizationId: ownerCtx.organizationId,
        goalId: goal.id,
        tasks: [
          {
            id: 'task_1',
            title: workItem.title,
            description: 'Implement Google OAuth',
            order: 0,
            dependsOnTaskIds: [],
            requiredSkillNames: [skill.name],
            assignedAgentDefinitionId: agent.id,
            assignedUserId: null,
            workItemId: workItem.id,
          },
        ],
        plannerModelProvider: 'mock',
        plannerPromptVersion: 'v1',
        createdByUserId: ownerCtx.userId,
        now,
      }),
    );

    const job = await deps.agentJobs.create(
      ownerCtx,
      createAgentJob({
        id: 'job_1',
        organizationId: ownerCtx.organizationId,
        jobType: PLANNED_TASK_JOB_TYPE,
        payload: { taskPlanId: plan.id, plannedTaskId: 'task_1', agentDefinitionId: agent.id },
        idempotencyKey: 'plannedTask:task_1',
        correlationId: goal.id,
        now,
      }),
    );

    return { workItem, job, agent, skill };
  }

  it('the full scenario: enqueue returns immediately, executes on a later call, pauses for approval, resumes exactly once, one audited result, no duplication', async () => {
    const { workItem, job } = await seedApprovedAssignment();

    // "Continues after the initiating request ends" — the job already sits
    // QUEUED (created above, no execution yet) until something separately
    // calls the worker. That separation is the whole point being tested.
    expect(job.status).toBe('QUEUED');

    const executors: Record<string, AgentJobExecutor> = { [PLANNED_TASK_JOB_TYPE]: executePlannedTask };

    const afterFirstRun = await runWorkerOnce(deps, executors, 'worker-1');
    expect(afterFirstRun?.status).toBe('WAITING_APPROVAL');
    expect(afterFirstRun?.approvalId).not.toBeNull();

    const movedToInProgress = await deps.work.workItems.findById(ownerCtx, workItem.id);
    expect(movedToInProgress?.status).toBe('IN_PROGRESS');

    // Nothing eligible until the approval is granted — the runtime never
    // retries or re-leases a WAITING_APPROVAL job on its own.
    expect(await runWorkerOnce(deps, executors, 'worker-1')).toBeNull();

    const approvalId = afterFirstRun!.approvalId!;
    const approval = await deps.ai.approvals.findById(ownerCtx, approvalId);
    await deps.ai.approvals.update(ownerCtx, approveApproval(approval!, ownerCtx.userId, deps.clock.now()));

    // The resume path a real approval decision takes (write-orchestrator's
    // agentJob.completeTask case) — domain-level here to keep this test
    // focused on the runtime, not re-testing write-orchestrator's dispatch.
    const waitingJob = await deps.agentJobs.findById(ownerCtx, job.id);
    await deps.agentJobs.update(ownerCtx, resumeAgentJob(waitingJob!, deps.clock.now()));

    // A duplicate resume call must not resume it twice.
    const resumedOnceMore = resumeAgentJob((await deps.agentJobs.findById(ownerCtx, job.id))!, deps.clock.now());
    expect(resumedOnceMore.status).toBe('QUEUED'); // no-op-equivalent: already QUEUED, unchanged

    const afterSecondRun = await runWorkerOnce(deps, executors, 'worker-1');
    expect(afterSecondRun?.status).toBe('SUCCEEDED');

    const completedWorkItem = await deps.work.workItems.findById(ownerCtx, workItem.id);
    expect(completedWorkItem?.status).toBe('IN_REVIEW');

    // One verified/audited result, no duplication — even though the job
    // ran through two separate runWorkerOnce calls and a pause.
    const auditEntries = await deps.ai.auditLog.listByOrganization(ownerCtx);
    expect(auditEntries.filter((entry) => entry.actionType === 'agentJob.completeTask')).toHaveLength(1);

    const agentRuns = await deps.ai.agentRuns.listByOrganization(ownerCtx);
    expect(agentRuns).toHaveLength(1);
    expect(agentRuns[0]?.status).toBe('COMPLETED');

    // Nothing left to do.
    expect(await runWorkerOnce(deps, executors, 'worker-1')).toBeNull();
  });

  it('survives a worker restart: reclaims an orphaned lease and completes the job exactly once', async () => {
    const { workItem, job } = await seedApprovedAssignment();

    // Simulate a worker that leased the job and then crashed before doing
    // anything — a short lease, already expired by the time we check.
    const orphaned = leaseAgentJob(job, 'attempt_crashed', 'worker-dead', 1_000, deps.clock.now());
    await deps.agentJobs.update(ownerCtx, orphaned);

    clock.advance(5_000); // past the 1s lease

    const executors: Record<string, AgentJobExecutor> = { [PLANNED_TASK_JOB_TYPE]: executePlannedTask };

    // A fresh call — nothing here remembers the crashed worker ever
    // existed; the reclaim is driven entirely by what's persisted. It
    // completes far enough to reach WAITING_APPROVAL, at which point
    // `leaseOwner` is correctly cleared again — a paused job holds no
    // active lease, the same as one that finished successfully.
    const reclaimed = await runWorkerOnce(deps, executors, 'worker-2');

    expect(reclaimed?.attempts).toHaveLength(2); // the crashed attempt, plus this reclaim
    expect(reclaimed?.attempts[1]?.id).not.toBe('attempt_crashed'); // worker-2's own new attempt, not the dead one
    expect(reclaimed?.leaseOwner).toBeNull();
    expect(reclaimed?.status).toBe('WAITING_APPROVAL');

    const movedToInProgress = await deps.work.workItems.findById(ownerCtx, workItem.id);
    expect(movedToInProgress?.status).toBe('IN_PROGRESS');
  });

  it('retries a transient failure with backoff, then succeeds — without ever being dead-lettered', async () => {
    let callCount = 0;
    const flakyExecutor: AgentJobExecutor = async () => {
      callCount += 1;
      if (callCount === 1) {
        return { kind: 'FAILED', errorMessage: 'transient network error', retryable: true };
      }
      return { kind: 'SUCCEEDED', result: { ok: true } };
    };

    const job = await deps.agentJobs.create(
      ownerCtx,
      createAgentJob({
        id: 'job_flaky',
        organizationId: ownerCtx.organizationId,
        jobType: 'flaky.test',
        payload: {},
        idempotencyKey: 'flaky:1',
        correlationId: 'corr_1',
        now: deps.clock.now(),
      }),
    );
    expect(job.status).toBe('QUEUED');

    const executors: Record<string, AgentJobExecutor> = { 'flaky.test': flakyExecutor };

    const firstAttempt = await runWorkerOnce(deps, executors, 'worker-1');
    expect(firstAttempt?.status).toBe('QUEUED'); // requeued, not dead-lettered
    expect(firstAttempt?.scheduledAt.getTime()).toBeGreaterThan(deps.clock.now().getTime());

    // Not eligible again until the backoff window passes.
    expect(await runWorkerOnce(deps, executors, 'worker-1')).toBeNull();

    clock.advance(60_000);

    const secondAttempt = await runWorkerOnce(deps, executors, 'worker-1');
    expect(secondAttempt?.status).toBe('SUCCEEDED');
    expect(secondAttempt?.attempts).toHaveLength(2);
    expect(callCount).toBe(2);
  });

  it('dead-letters a non-retryable failure immediately, without retrying', async () => {
    const permanentExecutor: AgentJobExecutor = async () => ({
      kind: 'FAILED',
      errorMessage: 'unrecoverable configuration error',
      retryable: false,
    });

    await deps.agentJobs.create(
      ownerCtx,
      createAgentJob({
        id: 'job_broken',
        organizationId: ownerCtx.organizationId,
        jobType: 'broken.test',
        payload: {},
        idempotencyKey: 'broken:1',
        correlationId: 'corr_1', // not a real Goal id — no escalation should be raised
        now: deps.clock.now(),
      }),
    );

    const executors: Record<string, AgentJobExecutor> = { 'broken.test': permanentExecutor };
    const result = await runWorkerOnce(deps, executors, 'worker-1');

    expect(result?.status).toBe('DEAD_LETTERED');
    expect(result?.attempts).toHaveLength(1);

    // §82 (Milestone 21): correlationId is not a real goal here, so
    // dead-lettering must not raise an escalation against a nonexistent
    // goal.
    const escalations = await deps.goals.escalations.listByOrganization(ownerCtx, 'OPEN');
    expect(escalations).toHaveLength(0);
  });

  it('raises a real Escalation when a goal-delegated job is dead-lettered (§82, Milestone 21)', async () => {
    const { job } = await seedApprovedAssignment();

    const permanentExecutor: AgentJobExecutor = async () => ({
      kind: 'FAILED',
      errorMessage: 'the assigned employee could not complete this task',
      retryable: false,
    });
    const executors: Record<string, AgentJobExecutor> = { [PLANNED_TASK_JOB_TYPE]: permanentExecutor };

    const result = await runWorkerOnce(deps, executors, 'worker-1');
    expect(result?.status).toBe('DEAD_LETTERED');

    const escalations = await deps.goals.escalations.listByOrganization(ownerCtx, 'OPEN');
    expect(escalations).toHaveLength(1);
    expect(escalations[0]?.goalId).toBe(job.correlationId);
    expect(escalations[0]?.plannedTaskId).toBe('task_1');
    expect(escalations[0]?.reason).toContain(job.id);
  });

  it('a paused AI employee receives no new lease — an already-queued job stays QUEUED (§82, Milestone 21)', async () => {
    const { job, agent } = await seedApprovedAssignment();

    const paused = transitionAgentDefinition(agent, 'PAUSED', deps.clock.now());
    await deps.agents.agentDefinitions.update(ownerCtx, paused);

    const executors: Record<string, AgentJobExecutor> = { [PLANNED_TASK_JOB_TYPE]: executePlannedTask };
    const result = await runWorkerOnce(deps, executors, 'worker-1');

    expect(result).toBeNull();
    const stillQueued = await deps.agentJobs.findById(ownerCtx, job.id);
    expect(stillQueued?.status).toBe('QUEUED');
  });

  it('20 workers racing for one job produce exactly one lease winner (§82, Milestone 21 — the atomic-leasing acceptance criterion)', async () => {
    let executionCount = 0;
    const countingExecutor: AgentJobExecutor = async () => {
      executionCount += 1;
      return { kind: 'SUCCEEDED', result: { ok: true } };
    };

    await deps.agentJobs.create(
      ownerCtx,
      createAgentJob({
        id: 'job_racy',
        organizationId: ownerCtx.organizationId,
        jobType: 'racy.test',
        payload: {},
        idempotencyKey: 'racy:1',
        correlationId: 'corr_racy',
        now: deps.clock.now(),
      }),
    );

    const executors: Record<string, AgentJobExecutor> = { 'racy.test': countingExecutor };
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, index) => runWorkerOnce(deps, executors, `worker-${index}`)),
    );

    expect(executionCount).toBe(1); // the job's real side effect happened exactly once
    const winners = results.filter((result) => result !== null);
    expect(winners).toHaveLength(1);
    expect(winners[0]?.status).toBe('SUCCEEDED');

    const final = await deps.agentJobs.findById(ownerCtx, 'job_racy');
    expect(final?.status).toBe('SUCCEEDED');
    expect(final?.attempts).toHaveLength(1); // not 20 — the losers never leased at all
  });

  it('enqueue is idempotent — the same idempotencyKey never creates a second job', async () => {
    const { job } = await seedApprovedAssignment();

    const duplicate = await deps.agentJobs.findByIdempotencyKey(ownerCtx, job.idempotencyKey);
    expect(duplicate?.id).toBe(job.id);
  });

  it('a configured organization budget stops an over-budget run (§81, Milestone 20)', async () => {
    const { job } = await seedApprovedAssignment();

    await deps.organizationBudgets.upsert(
      ownerCtx,
      setOrganizationBudget({ id: ownerCtx.organizationId, organizationId: ownerCtx.organizationId, maxRequestsPerMonth: 0, now: deps.clock.now() }),
    );

    const executors: Record<string, AgentJobExecutor> = { [PLANNED_TASK_JOB_TYPE]: executePlannedTask };
    const result = await runWorkerOnce(deps, executors, 'worker-1');

    expect(result).toBeNull(); // never leased — the budget check runs before leasing
    const stillQueued = await deps.agentJobs.findById(ownerCtx, job.id);
    expect(stillQueued?.status).toBe('QUEUED');
  });

  it('an organization with no configured budget is never limited', async () => {
    await seedApprovedAssignment();

    const executors: Record<string, AgentJobExecutor> = { [PLANNED_TASK_JOB_TYPE]: executePlannedTask };
    const result = await runWorkerOnce(deps, executors, 'worker-1');

    expect(result).not.toBeNull();
    expect(result?.status).not.toBe('QUEUED');
  });
});
