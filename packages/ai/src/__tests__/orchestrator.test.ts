import { beforeEach, describe, expect, it } from 'vitest';

import {
  changeWorkItemStatus,
  createProjectForContext,
  createWorkItemForContext,
  fixedClock,
  sequentialIdGenerator,
} from '@pulseos/application';
import { createInMemoryAiRepositories, createInMemoryWorkRepositories } from '@pulseos/database';
import type { Role, TenantContext } from '@pulseos/domain';
import { AGENT_STEPS } from '@pulseos/domain';
import { AppError } from '@pulseos/shared';

import { type AskAiDeps, askAi } from '../orchestrator/orchestrator';
import { MockAIModelProvider } from '../providers/mock-provider';

const NOW = new Date('2026-01-01T00:00:00.000Z');

function ctxFor(roles: Role[], organizationId = 'org_a', userId = 'user_a'): TenantContext {
  return { userId, organizationId, membershipId: `mem_${userId}`, roles };
}

describe('askAi (Milestone 5 — read-only orchestrator)', () => {
  let deps: AskAiDeps;
  let ownerCtx: TenantContext;
  let projectId: string;

  beforeEach(async () => {
    deps = {
      work: createInMemoryWorkRepositories(),
      ai: createInMemoryAiRepositories(),
      clock: fixedClock(NOW),
      ids: sequentialIdGenerator(),
      provider: new MockAIModelProvider(),
    };

    ownerCtx = ctxFor(['OWNER']);

    const project = await createProjectForContext(deps, ownerCtx, { name: 'Payment Platform' });
    projectId = project.id;
  });

  it("answers 'what's blocked?' grounded in a real blocked item, with a full contract trail", async () => {
    const item = await createWorkItemForContext(deps, ownerCtx, {
      projectId,
      type: 'TASK',
      title: 'Migrate settlement job',
    });
    await changeWorkItemStatus(deps, ownerCtx, item.id, 'TODO');
    await changeWorkItemStatus(deps, ownerCtx, item.id, 'IN_PROGRESS');
    await changeWorkItemStatus(deps, ownerCtx, item.id, 'BLOCKED');

    const run = await askAi(deps, ownerCtx, { question: "What's blocked?" });

    expect(run.status).toBe('COMPLETED');
    expect(run.result).toContain('Migrate settlement job');
    // The full §18 contract, in order, every time.
    expect(run.steps.map((step) => step.step)).toEqual(AGENT_STEPS);
    expect(run.actions.length).toBeGreaterThan(0);
    expect(run.actions.every((action) => action.result === 'SUCCESS')).toBe(true);
  });

  it("answers 'nothing is blocked' truthfully when nothing is", async () => {
    const run = await askAi(deps, ownerCtx, { question: "What's blocked?" });

    expect(run.result).toContain('Nothing is blocked');
  });

  it('persists the AgentRun and writes exactly one audit log entry for the query', async () => {
    const run = await askAi(deps, ownerCtx, { question: 'What is at risk?' });

    const stored = await deps.ai.agentRuns.findById(ownerCtx, run.id);
    expect(stored?.status).toBe('COMPLETED');

    const auditEntries = await deps.ai.auditLog.listByOrganization(ownerCtx);
    expect(auditEntries).toHaveLength(1);
    expect(auditEntries[0]).toMatchObject({
      actionType: 'ai.query',
      agentRunId: run.id,
      result: 'SUCCESS',
    });
  });

  it('refuses a caller without ai.query, and records nothing', async () => {
    const clientCtx = ctxFor(['CLIENT']);

    await expect(askAi(deps, clientCtx, { question: 'Anything?' })).rejects.toThrowError(AppError);

    expect(await deps.ai.agentRuns.listByOrganization(clientCtx)).toHaveLength(0);
  });

  it('never returns another organization’s data', async () => {
    const otherCtx = ctxFor(['OWNER'], 'org_b', 'user_b');
    await createProjectForContext(deps, otherCtx, { name: 'Unrelated Org Project' });

    const item = await createWorkItemForContext(deps, ownerCtx, {
      projectId,
      type: 'BUG',
      title: 'Org A only bug',
    });
    await changeWorkItemStatus(deps, ownerCtx, item.id, 'TODO');
    await changeWorkItemStatus(deps, ownerCtx, item.id, 'IN_PROGRESS');
    await changeWorkItemStatus(deps, ownerCtx, item.id, 'BLOCKED');

    const run = await askAi(deps, otherCtx, { question: "What's blocked?" });

    expect(run.result).not.toContain('Org A only bug');
  });
});
