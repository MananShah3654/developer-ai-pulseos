import { beforeEach, describe, expect, it } from 'vitest';

import {
  createInMemoryAgentRepositories,
  createInMemoryAiRepositories,
  createInMemoryIntegrationRepositories,
} from '@pulseos/database';
import { connectIntegration, type Role, type TenantContext } from '@pulseos/domain';
import { AppError } from '@pulseos/shared';

import { fixedClock, sequentialIdGenerator } from '../ports';
import {
  type AgentServiceDeps,
  createAgentDefinitionForContext,
  createSkillDefinitionForContext,
  getAgentDefinition,
  transitionAgentDefinitionStatus,
  updateAgentDefinitionForContext,
} from '../services/agent-service';

/** MILESTONE 13 REQUIRED TEST: create definition -> assign skill/permissions/budget -> activate -> pause -> audit history. */

const NOW = new Date('2026-01-01T00:00:00.000Z');

function ctxFor(roles: Role[], organizationId = 'org_a', userId = 'user_a'): TenantContext {
  return { userId, organizationId, membershipId: `mem_${userId}`, roles };
}

describe('agent-service (Milestone 13)', () => {
  let deps: AgentServiceDeps;
  let ownerCtx: TenantContext;

  beforeEach(() => {
    deps = {
      agents: createInMemoryAgentRepositories(),
      integrations: createInMemoryIntegrationRepositories(),
      ai: createInMemoryAiRepositories(),
      clock: fixedClock(NOW),
      ids: sequentialIdGenerator(),
    };
    ownerCtx = ctxFor(['OWNER']);
  });

  it('create -> assign skill/permissions/budget -> activate -> pause -> audit history', async () => {
    const skill = await createSkillDefinitionForContext(deps, ownerCtx, {
      name: 'Suggest test scenarios',
      actionType: 'qa.suggestTestScenarios',
      riskCategory: 'READ_ONLY',
      approvalPolicy: 'AUTO_ALLOWED',
    });

    let agent = await createAgentDefinitionForContext(deps, ownerCtx, {
      name: 'AI QA Engineer',
      roleTemplate: 'QA',
      permissions: ['work.read', 'ai.query'],
    });

    expect(agent.status).toBe('DRAFT');

    agent = await updateAgentDefinitionForContext(deps, ownerCtx, agent.id, {
      skillIds: [skill.id],
      budget: { maxRequestsPerDay: 50, maxCostUsdPerMonth: 20 },
    });

    expect(agent.skillIds).toEqual([skill.id]);
    expect(agent.version).toBe(2);

    agent = await transitionAgentDefinitionStatus(deps, ownerCtx, agent.id, 'TESTING');
    agent = await transitionAgentDefinitionStatus(deps, ownerCtx, agent.id, 'ACTIVE');
    expect(agent.status).toBe('ACTIVE');

    agent = await transitionAgentDefinitionStatus(deps, ownerCtx, agent.id, 'PAUSED');
    expect(agent.status).toBe('PAUSED');

    const auditEntries = await deps.ai.auditLog.listByOrganization(ownerCtx);
    const actionTypes = auditEntries.map((entry) => entry.actionType);

    expect(actionTypes).toContain('agent.skill_created');
    expect(actionTypes).toContain('agent.definition_created');
    expect(actionTypes).toContain('agent.definition_updated');
    expect(actionTypes).toContain('agent.status_testing');
    expect(actionTypes).toContain('agent.status_active');
    expect(actionTypes).toContain('agent.status_paused');
  });

  it('refuses to activate when a required connector is not connected', async () => {
    const skill = await createSkillDefinitionForContext(deps, ownerCtx, {
      name: 'Create Jira issue',
      actionType: 'jira.createIssue',
      requiredConnectors: ['JIRA'],
      riskCategory: 'WRITE_EXTERNAL',
      approvalPolicy: 'REQUIRES_APPROVAL',
    });

    let agent = await createAgentDefinitionForContext(deps, ownerCtx, { name: 'Jira Bot' });
    agent = await updateAgentDefinitionForContext(deps, ownerCtx, agent.id, { skillIds: [skill.id] });
    agent = await transitionAgentDefinitionStatus(deps, ownerCtx, agent.id, 'TESTING');

    await expect(
      transitionAgentDefinitionStatus(deps, ownerCtx, agent.id, 'ACTIVE'),
    ).rejects.toThrowError(AppError);

    const reloaded = await getAgentDefinition(deps, ownerCtx, agent.id);
    expect(reloaded.status).toBe('TESTING');
  });

  it('activates once the required connector is connected', async () => {
    await deps.integrations.integrationAccounts.create(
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

    const skill = await createSkillDefinitionForContext(deps, ownerCtx, {
      name: 'Create Jira issue',
      actionType: 'jira.createIssue',
      requiredConnectors: ['JIRA'],
      riskCategory: 'WRITE_EXTERNAL',
      approvalPolicy: 'REQUIRES_APPROVAL',
    });

    let agent = await createAgentDefinitionForContext(deps, ownerCtx, { name: 'Jira Bot' });
    agent = await updateAgentDefinitionForContext(deps, ownerCtx, agent.id, { skillIds: [skill.id] });
    agent = await transitionAgentDefinitionStatus(deps, ownerCtx, agent.id, 'TESTING');
    agent = await transitionAgentDefinitionStatus(deps, ownerCtx, agent.id, 'ACTIVE');

    expect(agent.status).toBe('ACTIVE');
  });

  it('refuses to grant a permission the actor does not hold — privilege delegation boundary', async () => {
    const developerCtx = ctxFor(['DEVELOPER']);

    await expect(
      createAgentDefinitionForContext(deps, developerCtx, {
        name: 'Overprivileged Bot',
        permissions: ['organization.manage'], // DEVELOPER does not hold this
      }),
    ).rejects.toThrowError(AppError);
  });

  it('allows an actor to grant only permissions they themselves hold', async () => {
    const managerCtx = ctxFor(['MANAGER']);

    const agent = await createAgentDefinitionForContext(deps, managerCtx, {
      name: 'Scoped Bot',
      permissions: ['work.read'], // MANAGER holds this
    });

    expect(agent.permissions).toEqual(['work.read']);
  });

  it('refuses non-admin roles entirely — DEVELOPER lacks agent.manage', async () => {
    const developerCtx = ctxFor(['DEVELOPER']);

    await expect(
      createAgentDefinitionForContext(deps, developerCtx, { name: 'Should be refused' }),
    ).rejects.toThrowError(AppError);
  });

  it('CLIENT cannot even read agent definitions', async () => {
    const clientCtx = ctxFor(['CLIENT']);
    const agent = await createAgentDefinitionForContext(deps, ownerCtx, { name: 'Visible?' });

    await expect(getAgentDefinition(deps, clientCtx, agent.id)).rejects.toThrowError(AppError);
  });

  it('is tenant-isolated — one organization cannot read or bind another\'s definitions', async () => {
    const orgACtx = ctxFor(['OWNER'], 'org_a');
    const orgBCtx = ctxFor(['OWNER'], 'org_b');

    const agent = await createAgentDefinitionForContext(deps, orgACtx, { name: 'Org A Bot' });

    await expect(getAgentDefinition(deps, orgBCtx, agent.id)).rejects.toThrowError(AppError);

    const skill = await createSkillDefinitionForContext(deps, orgBCtx, {
      name: 'Org B skill',
      riskCategory: 'READ_ONLY',
      approvalPolicy: 'AUTO_ALLOWED',
    });

    // Org A cannot bind an org-A definition to an org-B skill — the skill lookup at activation time is tenant-scoped and finds nothing.
    let orgAAgent = await updateAgentDefinitionForContext(deps, orgACtx, agent.id, {
      skillIds: [skill.id],
    });
    orgAAgent = await transitionAgentDefinitionStatus(deps, orgACtx, orgAAgent.id, 'TESTING');

    await expect(
      transitionAgentDefinitionStatus(deps, orgACtx, orgAAgent.id, 'ACTIVE'),
    ).rejects.toThrowError(AppError);
  });
});
