import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { MockAIModelProvider as MockAIModelProviderType } from '@pulseos/ai';
import type { Role, TenantContext } from '@pulseos/domain';
import type * as GitHubIntegrations from '@pulseos/integrations-github';

import type { AgentJobRuntimeDeps } from '../agent-job-runtime';

/**
 * MILESTONE 21 REQUIRED TEST (§82): a resumed coding-assignment job whose
 * worker crashed *after* `createPullRequest` succeeded but *before* the
 * job's own `SUCCEEDED` status was durably persisted — an orphaned-lease
 * pickup re-runs the resume path, which must recognize GitHub's own
 * real "a pull request already exists for this branch" conflict as
 * success (look the PR back up) rather than retrying it into a
 * dead letter. `getGitHubService` is mocked because the real
 * `MockGitHubService` (unlike real GitHub) is constructed fresh inside
 * the executor on every call and so cannot itself remember a PR across
 * two separate `runWorkerOnce` invocations the way a real, stateful
 * GitHub API would — this test stands in for that real-adapter
 * behavior directly.
 */

const createPullRequest = vi.fn();
const listPullRequests = vi.fn();

vi.mock('@pulseos/integrations-github', async (importOriginal) => {
  const actual = await importOriginal<typeof GitHubIntegrations>();
  return {
    ...actual,
    getGitHubService: vi.fn(() => ({
      createPullRequest,
      listPullRequests,
      searchIssues: vi.fn(),
      getIssue: vi.fn(),
      listRepositories: vi.fn(),
      getChecks: vi.fn(),
    })),
  };
});

const { conflictError } = await import('@pulseos/shared');
const {
  createAgentDefinitionForContext,
  createProjectForContext,
  createWorkItemForContext,
  sequentialIdGenerator,
  transitionAgentDefinitionStatus,
} = await import('@pulseos/application');
const { startCodingAssignment, MockAIModelProvider } = await import('@pulseos/ai');
const {
  createInMemoryAgentRepositories,
  createInMemoryAiRepositories,
  createInMemoryGitHubRepositories,
  createInMemoryGoalRepositories,
  createInMemoryIntegrationRepositories,
  createInMemoryWorkRepositories,
  InMemoryAgentJobRepository,
  InMemoryCodingRunRepository,
  InMemoryOrganizationBudgetRepository,
} = await import('@pulseos/database');
const { approveApproval, connectGitHubRepository, resumeAgentJob } = await import('@pulseos/domain');
const { LocalGitCodingRuntimeProvider } = await import('@pulseos/integrations-coding-runtime');
const { runWorkerOnce } = await import('../agent-job-runtime');
const { CODING_ASSIGNMENT_JOB_TYPE, executeCodingAssignment } = await import('../coding-run-executor');

const NOW = new Date('2026-01-01T00:00:00.000Z');

function ctxFor(roles: Role[], organizationId = 'org_a', userId = 'user_a'): TenantContext {
  return { userId, organizationId, membershipId: `mem_${userId}`, roles };
}

describe('coding-run-executor PR-creation idempotency (Milestone 21)', () => {
  let deps: AgentJobRuntimeDeps & { provider: MockAIModelProviderType };
  let managerCtx: TenantContext;
  let projectId: string;

  beforeEach(async () => {
    createPullRequest.mockReset();
    listPullRequests.mockReset();

    const noopStorage = {
      async upload() {},
      async download(): Promise<never> {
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

  it(
    'recovers from GitHub\'s own "pull request already exists" conflict instead of failing the job',
    async () => {
      const created = await createAgentDefinitionForContext(deps, managerCtx, { name: 'Dev Bot' });
      await transitionAgentDefinitionStatus(deps, managerCtx, created.id, 'TESTING');
      await transitionAgentDefinitionStatus(deps, managerCtx, created.id, 'ACTIVE');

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

      const workItem = await createWorkItemForContext(deps, managerCtx, {
        projectId,
        type: 'TASK',
        title: 'Track onboarding follow-up',
      });

      const { codingRun } = await startCodingAssignment(deps, managerCtx, {
        workItemId: workItem.id,
        agentDefinitionId: created.id,
        repositoryId: repo.id,
      });

      const executors = { [CODING_ASSIGNMENT_JOB_TYPE]: executeCodingAssignment };
      const afterFirstRun = await runWorkerOnce(deps, executors, 'worker-1');
      const approvalId = afterFirstRun!.approvalId!;
      const approval = await deps.ai.approvals.findById(managerCtx, approvalId);
      await deps.ai.approvals.update(managerCtx, approveApproval(approval!, managerCtx.userId, deps.clock.now()));

      const waitingJob = await deps.agentJobs.findById(managerCtx, codingRun.agentJobId!);
      await deps.agentJobs.update(managerCtx, resumeAgentJob(waitingJob!, deps.clock.now()));

      const runAfterCurrentCodingRun = await deps.codingRuns.findById(managerCtx, codingRun.id);
      const branchName = runAfterCurrentCodingRun!.branchName;

      // GitHub's own real uniqueness — a prior attempt already opened this PR.
      createPullRequest.mockRejectedValue(
        conflictError(`A pull request already exists for branch "${branchName}"`, {
          code: 'github.pull_request_already_exists',
          details: { headBranch: branchName },
        }),
      );
      listPullRequests.mockResolvedValue([
        {
          number: 42,
          title: 'Track onboarding follow-up',
          body: '',
          state: 'open',
          headRef: branchName,
          baseRef: 'main',
          authorLogin: 'pulseos-developer-agent',
          url: `https://github.com/acme-demo/payment-platform/pull/42`,
          createdAt: NOW,
          updatedAt: NOW,
          mergedAt: null,
        },
      ]);

      const afterSecondRun = await runWorkerOnce(deps, executors, 'worker-1');

      expect(afterSecondRun?.status).toBe('SUCCEEDED'); // not FAILED/DEAD_LETTERED
      const finished = await deps.codingRuns.findById(managerCtx, codingRun.id);
      expect(finished?.status).toBe('PR_PROPOSED');
      expect(finished?.pullRequestNumber).toBe(42);
    },
    30_000,
  );
});
