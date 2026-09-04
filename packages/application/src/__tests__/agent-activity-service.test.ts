import { beforeEach, describe, expect, it } from 'vitest';

import { InMemoryAgentJobRepository, InMemoryCodingRunRepository } from '@pulseos/database';
import { createAgentJob, createCodingRun, type Role, type TenantContext } from '@pulseos/domain';
import { AppError } from '@pulseos/shared';

import { sequentialIdGenerator } from '../ports/id-generator';
import { listAgentActivity, type AgentActivityServiceDeps } from '../services/agent-activity-service';

/**
 * MILESTONE 19 REQUIRED TEST: authorization for admin/manager/developer/
 * QA/viewer-shaped roles on the AI employee activity read path, plus the
 * real filtering (one employee's activity never includes another's).
 */

const NOW = new Date('2026-01-01T00:00:00.000Z');

function ctxFor(roles: Role[], organizationId = 'org_a', userId = 'user_a'): TenantContext {
  return { userId, organizationId, membershipId: `mem_${userId}`, roles };
}

describe('listAgentActivity (Milestone 19)', () => {
  let deps: AgentActivityServiceDeps;
  let ownerCtx: TenantContext;

  beforeEach(() => {
    deps = {
      agentJobs: new InMemoryAgentJobRepository(),
      codingRuns: new InMemoryCodingRunRepository(),
      clock: { now: () => NOW },
      ids: sequentialIdGenerator(),
    };
    ownerCtx = ctxFor(['OWNER']);
  });

  it('returns only the jobs and coding runs belonging to the requested employee', async () => {
    await deps.agentJobs.create(
      ownerCtx,
      createAgentJob({
        id: 'job_1',
        organizationId: ownerCtx.organizationId,
        jobType: 'plannedTask.execute',
        payload: { agentDefinitionId: 'agent_a' },
        idempotencyKey: 'k1',
        correlationId: 'corr_1',
        now: NOW,
      }),
    );
    await deps.agentJobs.create(
      ownerCtx,
      createAgentJob({
        id: 'job_2',
        organizationId: ownerCtx.organizationId,
        jobType: 'plannedTask.execute',
        payload: { agentDefinitionId: 'agent_b' },
        idempotencyKey: 'k2',
        correlationId: 'corr_2',
        now: NOW,
      }),
    );
    await deps.codingRuns.create(
      ownerCtx,
      createCodingRun({
        id: 'coderun_1',
        organizationId: ownerCtx.organizationId,
        workItemId: 'work_1',
        agentDefinitionId: 'agent_a',
        repositoryId: 'repo_1',
        branchName: 'pulseos/agent/coderun_1',
        baseBranch: 'main',
        createdByUserId: ownerCtx.userId,
        now: NOW,
      }),
    );

    const activity = await listAgentActivity(deps, ownerCtx, 'agent_a');

    expect(activity.jobs).toHaveLength(1);
    expect(activity.jobs[0]?.id).toBe('job_1');
    expect(activity.codingRuns).toHaveLength(1);
    expect(activity.codingRuns[0]?.id).toBe('coderun_1');
  });

  it('returns an empty activity for an employee with no runs', async () => {
    const activity = await listAgentActivity(deps, ownerCtx, 'agent_unused');
    expect(activity.jobs).toEqual([]);
    expect(activity.codingRuns).toEqual([]);
  });

  it.each<[string, Role[]]>([
    ['OWNER (admin)', ['OWNER']],
    ['MANAGER', ['MANAGER']],
    ['DEVELOPER', ['DEVELOPER']],
    ['QA', ['QA']],
  ])('allows %s to read employee activity (agent.read)', async (_label, roles) => {
    const ctx = ctxFor(roles, 'org_a', 'user_x');
    await expect(listAgentActivity(deps, ctx, 'agent_a')).resolves.toBeDefined();
  });

  it('refuses a viewer-shaped role without agent.read (CLIENT)', async () => {
    const clientCtx = ctxFor(['CLIENT'], 'org_a', 'user_client');
    await expect(listAgentActivity(deps, clientCtx, 'agent_a')).rejects.toThrowError(AppError);
  });
});
