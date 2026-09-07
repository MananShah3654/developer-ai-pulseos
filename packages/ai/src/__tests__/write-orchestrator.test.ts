import { beforeEach, describe, expect, it } from 'vitest';

import {
  createProjectForContext,
  createWorkItemForContext,
  fixedClock,
  sequentialIdGenerator,
} from '@pulseos/application';
import {
  createInMemoryAiRepositories,
  createInMemoryIntegrationRepositories,
  createInMemoryWorkRepositories,
  InMemoryAgentJobRepository,
} from '@pulseos/database';
import {
  approveApproval,
  connectIntegration,
  createJiraIssueSnapshot,
  createJiraProjectMapping,
  type Role,
  type TenantContext,
} from '@pulseos/domain';
import { MockJiraService } from '@pulseos/integrations-jira';
import { AppError } from '@pulseos/shared';

import {
  decideApproval,
  executeApproval,
  proposeJiraAction,
  type WriteOrchestratorDeps,
} from '../orchestrator/write-orchestrator';

const NOW = new Date('2026-01-01T00:00:00.000Z');

function ctxFor(roles: Role[], organizationId = 'org_a', userId = 'user_a'): TenantContext {
  return { userId, organizationId, membershipId: `mem_${userId}`, roles };
}

describe('proposeJiraAction / decideApproval / executeApproval (Milestone 6)', () => {
  let deps: WriteOrchestratorDeps;
  let ownerCtx: TenantContext;
  let projectId: string;

  beforeEach(async () => {
    deps = {
      work: createInMemoryWorkRepositories(),
      ai: createInMemoryAiRepositories(),
      integrations: createInMemoryIntegrationRepositories(),
      agentJobs: new InMemoryAgentJobRepository(),
      clock: fixedClock(NOW),
      ids: sequentialIdGenerator(),
      jira: new MockJiraService('DEMO'),
    };

    ownerCtx = ctxFor(['OWNER']);

    const project = await createProjectForContext(deps, ownerCtx, { name: 'Payment Platform' });
    projectId = project.id;

    const account = await deps.integrations.integrationAccounts.create(
      ownerCtx,
      connectIntegration({
        id: 'integ_1',
        organizationId: ownerCtx.organizationId,
        provider: 'JIRA',
        mock: true,
        baseUrl: 'https://mock-jira.local',
        connectedByUserId: ownerCtx.userId,
        now: NOW,
      }),
    );

    await deps.integrations.jiraProjectMappings.create(
      ownerCtx,
      createJiraProjectMapping({
        id: 'jmap_1',
        organizationId: ownerCtx.organizationId,
        projectId,
        jiraProjectKey: 'DEMO',
        integrationAccountId: account.id,
        now: NOW,
      }),
    );
  });

  it('a proposed create requires approval and does not touch Jira until approved', async () => {
    const proposal = await proposeJiraAction(deps, ownerCtx, {
      projectId,
      payload: {
        actionType: 'jira.createIssue',
        issueType: 'Bug',
        summary: 'Refund fails over $10k',
      },
    });

    expect(proposal.approval.status).toBe('PENDING');
    expect(await deps.jira.searchIssues({ projectKey: 'DEMO' })).toHaveLength(0);
  });

  it('approving executes the write end to end: proposes → approves → Jira issue actually created', async () => {
    const workItem = await createWorkItemForContext(deps, ownerCtx, {
      projectId,
      type: 'BUG',
      title: 'Refund fails over $10k',
    });

    const proposal = await proposeJiraAction(deps, ownerCtx, {
      projectId,
      targetWorkItemId: workItem.id,
      payload: {
        actionType: 'jira.createIssue',
        issueType: 'Bug',
        summary: 'Refund fails over $10k',
      },
    });

    const decided = await decideApproval(deps, ownerCtx, proposal.approval.id, 'APPROVE');

    expect(decided.status).toBe('APPROVED');
    expect(decided.executedAt).not.toBeNull();

    const created = await deps.jira.searchIssues({ projectKey: 'DEMO' });
    expect(created).toHaveLength(1);
    expect(created[0]?.summary).toBe('Refund fails over $10k');

    const snapshot = await deps.integrations.jiraIssueSnapshots.findByWorkItemId(
      ownerCtx,
      workItem.id,
    );
    expect(snapshot?.jiraKey).toBe(created[0]?.key);

    const linkedWorkItem = await deps.work.workItems.findById(ownerCtx, workItem.id);
    expect(linkedWorkItem?.externalLinks).toContainEqual(
      expect.objectContaining({ type: 'JIRA_ISSUE', externalId: created[0]?.key }),
    );
  });

  it('rejecting never executes the write', async () => {
    const proposal = await proposeJiraAction(deps, ownerCtx, {
      projectId,
      payload: {
        actionType: 'jira.createIssue',
        issueType: 'Task',
        summary: 'Should not be created',
      },
    });

    const decided = await decideApproval(deps, ownerCtx, proposal.approval.id, 'REJECT');

    expect(decided.status).toBe('REJECTED');
    expect(decided.executedAt).toBeNull();
    expect(await deps.jira.searchIssues({ projectKey: 'DEMO' })).toHaveLength(0);
  });

  it('surfaces a possible duplicate before creating a similar internal item', async () => {
    await createWorkItemForContext(deps, ownerCtx, {
      projectId,
      type: 'FEATURE',
      title: 'Support partial refunds in the dashboard',
    });

    const proposal = await proposeJiraAction(deps, ownerCtx, {
      projectId,
      payload: {
        actionType: 'jira.createIssue',
        issueType: 'Story',
        summary: 'Partial refund support',
      },
    });

    expect(proposal.duplicates.length).toBeGreaterThan(0);
  });

  it('is idempotent: executing an already-executed approval does not create a second issue', async () => {
    const proposal = await proposeJiraAction(deps, ownerCtx, {
      projectId,
      payload: {
        actionType: 'jira.createIssue',
        issueType: 'Task',
        summary: 'Retry-safe creation',
      },
    });

    const approved = await decideApproval(deps, ownerCtx, proposal.approval.id, 'APPROVE');
    expect(await deps.jira.searchIssues({ projectKey: 'DEMO' })).toHaveLength(1);

    // Simulates a retried execution (e.g. a worker retry after a timeout).
    const executedAgain = await executeApproval(deps, ownerCtx, approved.id);

    expect(executedAgain.executionResult).toEqual(approved.executionResult);
    expect(await deps.jira.searchIssues({ projectKey: 'DEMO' })).toHaveLength(1);
  });

  it(
    'closes the crash window between a successful Jira write and executedAt being persisted (§82, Milestone 21)',
    async () => {
      // executeApproval's own `executedAt !== null` guard is only durable
      // *after* this whole function returns — it cannot protect against a
      // crash between a real createIssue succeeding and that write landing.
      // Simulating exactly that: a real JiraIssueSnapshot already exists
      // for this work item, but the Approval itself was never marked
      // executed.
      const workItem = await createWorkItemForContext(deps, ownerCtx, {
        projectId,
        type: 'BUG',
        title: 'Crash-window regression',
      });

      const proposal = await proposeJiraAction(deps, ownerCtx, {
        projectId,
        targetWorkItemId: workItem.id,
        payload: {
          actionType: 'jira.createIssue',
          issueType: 'Bug',
          summary: 'Crash-window regression',
        },
      });

      await deps.integrations.jiraIssueSnapshots.create(
        ownerCtx,
        createJiraIssueSnapshot({
          id: 'snap_precrash',
          organizationId: ownerCtx.organizationId,
          workItemId: workItem.id,
          jiraIssueId: 'jira_1',
          jiraKey: 'DEMO-999',
          summary: 'Crash-window regression',
          status: 'To Do',
          url: 'https://mock-jira.local/browse/DEMO-999',
          now: NOW,
        }),
      );

      const approved = await deps.ai.approvals.update(
        ownerCtx,
        approveApproval(proposal.approval, ownerCtx.userId, deps.clock.now()),
      );
      // executedAt deliberately still null here — the crash-window state.
      expect(approved.executedAt).toBeNull();

      const executed = await executeApproval(deps, ownerCtx, approved.id);

      expect(executed.executionResult).toEqual({ key: 'DEMO-999', url: 'https://mock-jira.local/browse/DEMO-999' });
      // No new issue was created — the real Jira adapter was never called
      // a second time for this work item.
      expect(await deps.jira.searchIssues({ projectKey: 'DEMO' })).toHaveLength(0);
    },
  );

  it('proposes and executes an update and an assign against the mocked Jira adapter', async () => {
    const created = await deps.jira.createIssue({
      projectKey: 'DEMO',
      issueType: 'Task',
      summary: 'Original summary',
    });

    const updateProposal = await proposeJiraAction(deps, ownerCtx, {
      projectId,
      payload: { actionType: 'jira.updateIssue', key: created.key, summary: 'Updated summary' },
    });
    await decideApproval(deps, ownerCtx, updateProposal.approval.id, 'APPROVE');

    const assignProposal = await proposeJiraAction(deps, ownerCtx, {
      projectId,
      payload: { actionType: 'jira.assignIssue', key: created.key, accountId: 'acc_123' },
    });
    await decideApproval(deps, ownerCtx, assignProposal.approval.id, 'APPROVE');

    const finalIssue = await deps.jira.getIssue(created.key);
    expect(finalIssue.summary).toBe('Updated summary');
    expect(finalIssue.assigneeAccountId).toBe('acc_123');
  });

  it('refuses to propose without ai.execute', async () => {
    const developerCtx = ctxFor(['DEVELOPER']);

    await expect(
      proposeJiraAction(deps, developerCtx, {
        projectId,
        payload: { actionType: 'jira.createIssue', issueType: 'Task', summary: 'Sneaky create' },
      }),
    ).rejects.toThrowError(AppError);
  });

  it('refuses to decide an approval without approval.review', async () => {
    const proposal = await proposeJiraAction(deps, ownerCtx, {
      projectId,
      payload: { actionType: 'jira.createIssue', issueType: 'Task', summary: 'Needs a manager' },
    });

    const developerCtx = ctxFor(['DEVELOPER']);

    await expect(
      decideApproval(deps, developerCtx, proposal.approval.id, 'APPROVE'),
    ).rejects.toThrowError(AppError);
  });
});
