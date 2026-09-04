import { beforeEach, describe, expect, it } from 'vitest';

import {
  createAgentDefinitionForContext,
  createProjectForContext,
  createWorkItemForContext,
  sequentialIdGenerator,
  transitionAgentDefinitionStatus,
} from '@pulseos/application';
import { startCodingAssignment } from '@pulseos/ai';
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
import {
  approveApproval,
  connectGitHubRepository,
  resumeAgentJob,
  type Role,
  type TenantContext,
} from '@pulseos/domain';
import { MockAIModelProvider } from '@pulseos/ai';
import { LocalGitCodingRuntimeProvider } from '@pulseos/integrations-coding-runtime';
import type { ObjectStorage } from '@pulseos/storage';
import { AppError } from '@pulseos/shared';

import type { AgentJobExecutor, AgentJobRuntimeDeps } from '../agent-job-runtime';
import { runWorkerOnce } from '../agent-job-runtime';
import { CODING_ASSIGNMENT_JOB_TYPE, executeCodingAssignment } from '../coding-run-executor';

/**
 * MILESTONE 16 REQUIRED TEST: the exact exit-criteria scenario — a seeded
 * approved WorkItem, a Developer Agent that creates an isolated branch,
 * makes a small valid change, runs required checks, and proposes a linked
 * GitHub PR only after a human approves — plus the negative tests §77
 * requires (unauthorized repository, duplicate assignment).
 */

const NOW = new Date('2026-01-01T00:00:00.000Z');

function ctxFor(roles: Role[], organizationId = 'org_a', userId = 'user_a'): TenantContext {
  return { userId, organizationId, membershipId: `mem_${userId}`, roles };
}

describe('coding-run-executor (Milestone 16)', () => {
  let deps: AgentJobRuntimeDeps & {
    provider: MockAIModelProvider;
  };
  let managerCtx: TenantContext;
  let projectId: string;

  beforeEach(async () => {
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
      provider: new MockAIModelProvider(),
      clock: { now: () => NOW },
      ids: sequentialIdGenerator(),
    };
    managerCtx = ctxFor(['MANAGER']);

    const project = await createProjectForContext(deps, managerCtx, { name: 'Payment Platform' });
    projectId = project.id;
  });

  async function seedActiveAgent(): Promise<string> {
    const created = await createAgentDefinitionForContext(deps, managerCtx, { name: 'Dev Bot' });
    await transitionAgentDefinitionStatus(deps, managerCtx, created.id, 'TESTING');
    await transitionAgentDefinitionStatus(deps, managerCtx, created.id, 'ACTIVE');
    return created.id;
  }

  async function seedRepository(): Promise<string> {
    // A unique id per call, not `deps.ids.next('repo')` — the executor's
    // local git remote is intentionally *persistent* per repositoryId
    // (real production behavior: repeated assignments to the same
    // connected repo reuse the same local stand-in), so a deterministic,
    // test-reset-every-run id would collide with a previous run's pushed
    // branch and fail as a real non-fast-forward push rejection.
    const repo = await deps.github.repositories.create(
      managerCtx,
      connectGitHubRepository({
        id: `repo_${Date.now()}_${Math.random().toString(36).slice(2)}`,
        organizationId: managerCtx.organizationId,
        integrationAccountId: 'integ_1',
        owner: 'acme-demo',
        name: 'payment-platform',
        defaultBranch: 'main',
        url: 'https://github.com/acme-demo/payment-platform',
        now: NOW,
      }),
    );
    return repo.id;
  }

  it(
    'the full scenario: assignment -> workspace -> branch -> change -> tests -> approval -> PR proposal',
    async () => {
      const agentDefinitionId = await seedActiveAgent();
      const repositoryId = await seedRepository();
      const workItem = await createWorkItemForContext(deps, managerCtx, {
        projectId,
        type: 'TASK',
        title: 'Track onboarding follow-up',
      });

      const { codingRun, agentRun } = await startCodingAssignment(deps, managerCtx, {
        workItemId: workItem.id,
        agentDefinitionId,
        repositoryId,
      });

      expect(codingRun.status).toBe('PENDING');
      expect(codingRun.agentJobId).not.toBeNull();
      expect(agentRun.status).toBe('COMPLETED');

      const executors: Record<string, AgentJobExecutor> = {
        [CODING_ASSIGNMENT_JOB_TYPE]: executeCodingAssignment,
      };

      const afterFirstRun = await runWorkerOnce(deps, executors, 'worker-1');
      expect(afterFirstRun?.status).toBe('WAITING_APPROVAL');
      expect(afterFirstRun?.approvalId).not.toBeNull();

      const awaitingApproval = await deps.codingRuns.findById(managerCtx, codingRun.id);
      expect(awaitingApproval?.status).toBe('AWAITING_APPROVAL');
      expect(awaitingApproval?.changedFiles.length).toBeGreaterThan(0);
      expect(awaitingApproval?.steps.some((step) => step.type === 'FILE_CHANGE')).toBe(true);

      // Approve, then resume — the same path write-orchestrator's
      // code.proposePullRequest case takes, exercised at the domain level
      // here to keep this test focused on the runtime (same reasoning
      // agent-job-runtime.test.ts already documents for Milestone 15).
      const approvalId = afterFirstRun!.approvalId!;
      const approval = await deps.ai.approvals.findById(managerCtx, approvalId);
      await deps.ai.approvals.update(managerCtx, approveApproval(approval!, managerCtx.userId, deps.clock.now()));

      const waitingJob = await deps.agentJobs.findById(managerCtx, codingRun.agentJobId!);
      await deps.agentJobs.update(managerCtx, resumeAgentJob(waitingJob!, deps.clock.now()));

      const afterSecondRun = await runWorkerOnce(deps, executors, 'worker-1');
      expect(afterSecondRun?.status).toBe('SUCCEEDED');

      const finished = await deps.codingRuns.findById(managerCtx, codingRun.id);
      expect(finished?.status).toBe('PR_PROPOSED');
      expect(finished?.pullRequestNumber).not.toBeNull();
      expect(finished?.pullRequestUrl).not.toBeNull();
      expect(finished?.commitSha).not.toBeNull();

      const linkedWorkItem = await deps.work.workItems.findById(managerCtx, workItem.id);
      expect(linkedWorkItem?.externalLinks).toContainEqual(
        expect.objectContaining({ type: 'GITHUB_PULL_REQUEST' }),
      );

      const prSnapshots = await deps.github.pullRequestSnapshots.listByOrganization(managerCtx);
      expect(prSnapshots).toHaveLength(1);

      // Nothing left to do — no duplicate PR, no re-execution.
      expect(await runWorkerOnce(deps, executors, 'worker-1')).toBeNull();
    },
    30_000,
  );

  it('refuses to assign a repository not connected to this organization', async () => {
    const agentDefinitionId = await seedActiveAgent();
    const workItem = await createWorkItemForContext(deps, managerCtx, {
      projectId,
      type: 'TASK',
      title: 'Unauthorized repo attempt',
    });

    await expect(
      startCodingAssignment(deps, managerCtx, {
        workItemId: workItem.id,
        agentDefinitionId,
        repositoryId: 'repo_does_not_exist',
      }),
    ).rejects.toThrowError(AppError);
  });

  it('refuses a second active assignment on the same work item', async () => {
    const agentDefinitionId = await seedActiveAgent();
    const repositoryId = await seedRepository();
    const workItem = await createWorkItemForContext(deps, managerCtx, {
      projectId,
      type: 'TASK',
      title: 'Double assignment attempt',
    });

    await startCodingAssignment(deps, managerCtx, { workItemId: workItem.id, agentDefinitionId, repositoryId });

    await expect(
      startCodingAssignment(deps, managerCtx, { workItemId: workItem.id, agentDefinitionId, repositoryId }),
    ).rejects.toThrowError(AppError);
  });

  it('refuses a caller without agent.manage/work.assign', async () => {
    const agentDefinitionId = await seedActiveAgent();
    const repositoryId = await seedRepository();
    const workItem = await createWorkItemForContext(deps, managerCtx, {
      projectId,
      type: 'TASK',
      title: 'Permission boundary',
    });

    const developerCtx = ctxFor(['DEVELOPER'], managerCtx.organizationId, 'user_dev');

    await expect(
      startCodingAssignment(deps, developerCtx, { workItemId: workItem.id, agentDefinitionId, repositoryId }),
    ).rejects.toThrowError(AppError);
  });
});
