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
import type { Role, TenantContext } from '@pulseos/domain';
import { MockJiraService } from '@pulseos/integrations-jira';
import { AppError } from '@pulseos/shared';

import { proposeBugFromQaReport, suggestTestScenarios } from '../orchestrator/qa-orchestrator';
import { decideApproval, type WriteOrchestratorDeps } from '../orchestrator/write-orchestrator';
import { MockAIModelProvider } from '../providers/mock-provider';
import type { AIModelProvider } from '../providers/provider';

/** Satisfies both `WriteOrchestratorDeps` (used by `decideApproval`) and `QaOrchestratorDeps` (used by `proposeBugFromQaReport`/`suggestTestScenarios`) — the two share every field except `provider`. */
type TestDeps = WriteOrchestratorDeps & { readonly provider: AIModelProvider };

/** MILESTONE 11 REQUIRED TEST: "Integration test for the report-failure -> proposal -> approval -> linked-bug chain." */

const NOW = new Date('2026-01-01T00:00:00.000Z');

function ctxFor(roles: Role[], organizationId = 'org_a', userId = 'user_a'): TenantContext {
  return { userId, organizationId, membershipId: `mem_${userId}`, roles };
}

describe('proposeBugFromQaReport / suggestTestScenarios (Milestone 11)', () => {
  let deps: TestDeps;
  let ownerCtx: TenantContext;
  let qaCtx: TenantContext;
  let projectId: string;
  let workItemId: string;

  beforeEach(async () => {
    deps = {
      work: createInMemoryWorkRepositories(),
      ai: createInMemoryAiRepositories(),
      integrations: createInMemoryIntegrationRepositories(),
      agentJobs: new InMemoryAgentJobRepository(),
      clock: fixedClock(NOW),
      ids: sequentialIdGenerator(),
      jira: new MockJiraService('DEMO'),
      provider: new MockAIModelProvider(),
    };

    ownerCtx = ctxFor(['OWNER']);
    qaCtx = ctxFor(['QA']);

    const project = await createProjectForContext(deps, ownerCtx, { name: 'Payment Platform' });
    projectId = project.id;

    const workItem = await createWorkItemForContext(deps, ownerCtx, {
      projectId,
      type: 'FEATURE',
      title: 'Partial refunds',
    });
    workItemId = workItem.id;
  });

  it('a QA report requires approval and creates nothing until approved', async () => {
    const result = await proposeBugFromQaReport(deps, qaCtx, {
      workItemId,
      projectId,
      failureDescription: 'The refund button causes a crash when the amount is negative.',
    });

    expect(result.approval.status).toBe('PENDING');
    expect(result.proposal.severity).toBe('CRITICAL');
    expect(await deps.work.workItems.list(qaCtx, { projectId })).toHaveLength(1);
  });

  it('approving executes end to end: report -> proposal -> approval -> a real linked Bug WorkItem', async () => {
    const result = await proposeBugFromQaReport(deps, qaCtx, {
      workItemId,
      projectId,
      failureDescription: 'The refund button causes a crash when the amount is negative.',
      requirementId: null,
      screenshotDocumentId: null,
    });

    const decided = await decideApproval(deps, ownerCtx, result.approval.id, 'APPROVE');

    expect(decided.status).toBe('APPROVED');
    expect(decided.executedAt).not.toBeNull();

    const items = await deps.work.workItems.list(qaCtx, { projectId });
    const bug = items.find((item) => item.type === 'BUG');

    expect(bug).toBeDefined();
    expect(bug?.source).toBe('QA');
    expect(bug?.externalLinks).toContainEqual(
      expect.objectContaining({ type: 'WORK_ITEM', externalId: workItemId }),
    );
  });

  it('rejecting never creates a bug', async () => {
    const result = await proposeBugFromQaReport(deps, qaCtx, {
      workItemId,
      projectId,
      failureDescription: 'Minor cosmetic issue with spacing.',
    });

    const decided = await decideApproval(deps, ownerCtx, result.approval.id, 'REJECT');

    expect(decided.status).toBe('REJECTED');
    const items = await deps.work.workItems.list(qaCtx, { projectId });
    expect(items.filter((item) => item.type === 'BUG')).toHaveLength(0);
  });

  it('refuses to propose without work.create', async () => {
    const clientCtx = ctxFor(['CLIENT']);

    await expect(
      proposeBugFromQaReport(deps, clientCtx, {
        workItemId,
        projectId,
        failureDescription: 'Should be refused.',
      }),
    ).rejects.toThrowError(AppError);
  });

  it('surfaces a possible duplicate before proposing a similarly titled bug', async () => {
    await createWorkItemForContext(deps, ownerCtx, {
      projectId,
      type: 'BUG',
      title: 'Refund button causes a crash on negative amounts',
    });

    const result = await proposeBugFromQaReport(deps, qaCtx, {
      workItemId,
      projectId,
      failureDescription: 'The refund button causes a crash when the amount is negative.',
    });

    expect(result.duplicates.length).toBeGreaterThan(0);
  });

  it('suggests test scenarios from a work item without requiring approval', async () => {
    const result = await suggestTestScenarios(deps, qaCtx, workItemId);

    expect(result.scenarios.scenarios.length).toBeGreaterThan(0);
    expect(result.agentRun.status).toBe('COMPLETED');
  });
});
