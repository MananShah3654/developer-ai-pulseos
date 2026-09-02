import { authorize, isPermission, permissionsForRoles } from '@pulseos/auth';
import type { AgentRepositories, IntegrationRepositories } from '@pulseos/database';
import type { AiRepositories } from '@pulseos/database';
import {
  type AgentBudget,
  type AgentDefinition,
  type AgentKnowledgeScope,
  type AgentStatus,
  createAgentDefinition,
  createAuditLogEntry,
  createSkillDefinition,
  type IntegrationProvider,
  type SkillApprovalPolicy,
  type SkillDefinition,
  type SkillRiskCategory,
  type TenantContext,
  transitionAgentDefinition,
  updateAgentDefinition,
  updateSkillDefinition,
} from '@pulseos/domain';
import { conflictError, notFoundError, validationError } from '@pulseos/shared';

import type { Clock, IdGenerator } from '../ports';

/**
 * AI workforce definitions (§74, Milestone 13). Governed configuration
 * only — no execution. Every write is audited the same way every other
 * approval-gated write in this system already is, even though a
 * definition change itself never requires human approval (only
 * *activation* has hard validation gates; there is no external system to
 * approve a write against yet).
 */
export interface AgentServiceDeps {
  readonly agents: AgentRepositories;
  readonly integrations: IntegrationRepositories;
  readonly ai: AiRepositories;
  readonly clock: Clock;
  readonly ids: IdGenerator;
}

async function recordAudit(
  deps: AgentServiceDeps,
  ctx: TenantContext,
  actionType: string,
  targetType: string,
  targetId: string,
  detail: string,
): Promise<void> {
  const now = deps.clock.now();

  await deps.ai.auditLog.create(
    ctx,
    createAuditLogEntry({
      id: deps.ids.next('audit'),
      organizationId: ctx.organizationId,
      userId: ctx.userId,
      actionType,
      targetType,
      targetId,
      result: 'SUCCESS',
      detail,
      correlationId: deps.ids.next('corr'),
      now,
    }),
  );
}

/**
 * "Deny activation when permissions exceed the actor's own delegable
 * permissions" (§74) — checked here at every create/edit too, not only at
 * activation, so a definition never even reaches `ACTIVE` holding a
 * permission nobody currently in the room could have granted it.
 */
function assertPermissionsWithinActor(ctx: TenantContext, permissions: readonly string[]): void {
  const actorPermissions = permissionsForRoles(ctx.roles);

  for (const permission of permissions) {
    if (!isPermission(permission)) {
      throw validationError(`Unknown permission: ${permission}`, {
        code: 'agent_definition.permission_unknown',
        userMessage: `"${permission}" is not a recognized permission.`,
        details: { permission },
      });
    }

    if (!actorPermissions.has(permission)) {
      throw validationError(
        `Cannot grant permission "${permission}" — it exceeds the actor's own permissions`,
        {
          code: 'agent_definition.permission_exceeds_actor',
          userMessage: `You cannot assign "${permission}" to an AI employee because you do not hold it yourself.`,
          details: { permission },
        },
      );
    }
  }
}

// ---- Skills ----

export interface CreateSkillDefinitionServiceInput {
  readonly name: string;
  readonly actionType?: string | null;
  readonly description?: string;
  readonly requiredConnectors?: readonly IntegrationProvider[];
  readonly riskCategory: SkillRiskCategory;
  readonly approvalPolicy: SkillApprovalPolicy;
  readonly costEstimate?: string | null;
}

export async function createSkillDefinitionForContext(
  deps: AgentServiceDeps,
  ctx: TenantContext,
  input: CreateSkillDefinitionServiceInput,
): Promise<SkillDefinition> {
  authorize(ctx, 'agent.manage');

  const skill = createSkillDefinition({
    id: deps.ids.next('skill'),
    organizationId: ctx.organizationId,
    now: deps.clock.now(),
    name: input.name,
    actionType: input.actionType,
    description: input.description,
    requiredConnectors: input.requiredConnectors,
    riskCategory: input.riskCategory,
    approvalPolicy: input.approvalPolicy,
    costEstimate: input.costEstimate,
  });

  const created = await deps.agents.skillDefinitions.create(ctx, skill);
  await recordAudit(
    deps,
    ctx,
    'agent.skill_created',
    'SkillDefinition',
    created.id,
    `Created skill "${created.name}"`,
  );

  return created;
}

export async function listSkillDefinitions(
  deps: AgentServiceDeps,
  ctx: TenantContext,
): Promise<readonly SkillDefinition[]> {
  authorize(ctx, 'agent.read');

  return deps.agents.skillDefinitions.listByOrganization(ctx);
}

export async function getSkillDefinition(
  deps: AgentServiceDeps,
  ctx: TenantContext,
  id: string,
): Promise<SkillDefinition> {
  authorize(ctx, 'agent.read');

  const skill = await deps.agents.skillDefinitions.findById(ctx, id);
  if (skill === null) {
    throw notFoundError(`Skill ${id} not found`, { code: 'skill_definition.not_found' });
  }

  return skill;
}

export interface UpdateSkillDefinitionServiceInput {
  readonly name?: string;
  readonly description?: string;
  readonly requiredConnectors?: readonly IntegrationProvider[];
  readonly riskCategory?: SkillRiskCategory;
  readonly approvalPolicy?: SkillApprovalPolicy;
  readonly costEstimate?: string | null;
}

export async function updateSkillDefinitionForContext(
  deps: AgentServiceDeps,
  ctx: TenantContext,
  id: string,
  input: UpdateSkillDefinitionServiceInput,
): Promise<SkillDefinition> {
  authorize(ctx, 'agent.manage');

  const skill = await getSkillDefinition(deps, ctx, id);
  const updated = updateSkillDefinition(skill, input, deps.clock.now());
  const saved = await deps.agents.skillDefinitions.update(ctx, updated);

  await recordAudit(
    deps,
    ctx,
    'agent.skill_updated',
    'SkillDefinition',
    saved.id,
    `Updated skill "${saved.name}" to v${saved.version}`,
  );

  return saved;
}

// ---- Agent definitions ----

export interface CreateAgentDefinitionServiceInput {
  readonly name: string;
  readonly roleTemplate?: string | null;
  readonly instructions?: string;
  readonly skillIds?: readonly string[];
  readonly permissions?: readonly string[];
  readonly knowledgeScope?: AgentKnowledgeScope;
  readonly requiredConnectors?: readonly IntegrationProvider[];
  readonly budget?: AgentBudget;
  readonly managerId?: string | null;
  readonly modelProvider?: string;
}

export async function createAgentDefinitionForContext(
  deps: AgentServiceDeps,
  ctx: TenantContext,
  input: CreateAgentDefinitionServiceInput,
): Promise<AgentDefinition> {
  authorize(ctx, 'agent.manage');
  assertPermissionsWithinActor(ctx, input.permissions ?? []);

  const definition = createAgentDefinition({
    id: deps.ids.next('agent'),
    organizationId: ctx.organizationId,
    createdByUserId: ctx.userId,
    modelProvider: input.modelProvider ?? 'mock',
    now: deps.clock.now(),
    name: input.name,
    roleTemplate: input.roleTemplate,
    instructions: input.instructions,
    skillIds: input.skillIds,
    permissions: input.permissions,
    knowledgeScope: input.knowledgeScope,
    requiredConnectors: input.requiredConnectors,
    budget: input.budget,
    managerId: input.managerId,
  });

  const created = await deps.agents.agentDefinitions.create(ctx, definition);
  await recordAudit(
    deps,
    ctx,
    'agent.definition_created',
    'AgentDefinition',
    created.id,
    `Created AI employee "${created.name}"`,
  );

  return created;
}

export async function listAgentDefinitions(
  deps: AgentServiceDeps,
  ctx: TenantContext,
  status?: AgentStatus,
): Promise<readonly AgentDefinition[]> {
  authorize(ctx, 'agent.read');

  return deps.agents.agentDefinitions.listByOrganization(ctx, status);
}

export async function getAgentDefinition(
  deps: AgentServiceDeps,
  ctx: TenantContext,
  id: string,
): Promise<AgentDefinition> {
  authorize(ctx, 'agent.read');

  const definition = await deps.agents.agentDefinitions.findById(ctx, id);
  if (definition === null) {
    throw notFoundError(`Agent definition ${id} not found`, { code: 'agent_definition.not_found' });
  }

  return definition;
}

export interface UpdateAgentDefinitionServiceInput {
  readonly name?: string;
  readonly instructions?: string;
  readonly skillIds?: readonly string[];
  readonly permissions?: readonly string[];
  readonly knowledgeScope?: AgentKnowledgeScope;
  readonly requiredConnectors?: readonly IntegrationProvider[];
  readonly budget?: AgentBudget;
  readonly managerId?: string | null;
}

export async function updateAgentDefinitionForContext(
  deps: AgentServiceDeps,
  ctx: TenantContext,
  id: string,
  input: UpdateAgentDefinitionServiceInput,
): Promise<AgentDefinition> {
  authorize(ctx, 'agent.manage');

  if (input.permissions !== undefined) assertPermissionsWithinActor(ctx, input.permissions);

  const definition = await getAgentDefinition(deps, ctx, id);
  const updated = updateAgentDefinition(definition, input, deps.clock.now());
  const saved = await deps.agents.agentDefinitions.update(ctx, updated);

  await recordAudit(
    deps,
    ctx,
    'agent.definition_updated',
    'AgentDefinition',
    saved.id,
    `Updated AI employee "${saved.name}" to v${saved.version}`,
  );

  return saved;
}

/**
 * Every check §74 requires before `ACTIVE`, in order, first failure wins:
 * every assigned skill exists in this org, every permission is held by the
 * activating actor, every required connector (own + every assigned
 * skill's) is connected, and budget values are sane. This is a
 * configuration-validity check, not a capability guarantee — it proves the
 * definition is coherent and within the actor's own authority, not that
 * its instructions will produce good outcomes (Milestone 20's evaluation
 * framework).
 */
async function assertCanActivate(
  deps: AgentServiceDeps,
  ctx: TenantContext,
  definition: AgentDefinition,
): Promise<void> {
  const skills: SkillDefinition[] = [];

  for (const skillId of definition.skillIds) {
    const skill = await deps.agents.skillDefinitions.findById(ctx, skillId);
    if (skill === null) {
      throw conflictError(`Cannot activate — skill ${skillId} does not exist`, {
        code: 'agent_definition.activation_missing_skill',
        userMessage: 'One of the assigned skills no longer exists.',
        details: { skillId },
      });
    }
    skills.push(skill);
  }

  assertPermissionsWithinActor(ctx, definition.permissions);

  const requiredConnectors = new Set<IntegrationProvider>([
    ...definition.requiredConnectors,
    ...skills.flatMap((skill) => skill.requiredConnectors),
  ]);

  for (const provider of requiredConnectors) {
    const account = await deps.integrations.integrationAccounts.findByProvider(ctx, provider);

    if (account === null || account.status !== 'CONNECTED') {
      throw conflictError(`Cannot activate — ${provider} is not connected`, {
        code: 'agent_definition.activation_missing_connector',
        userMessage: `Connect ${provider} before activating this employee.`,
        details: { provider },
      });
    }
  }

  const { maxRequestsPerDay, maxCostUsdPerMonth } = definition.budget;
  if ((maxRequestsPerDay !== null && maxRequestsPerDay < 0) || (maxCostUsdPerMonth !== null && maxCostUsdPerMonth < 0)) {
    throw validationError('Budget values must not be negative', {
      code: 'agent_definition.invalid_budget',
    });
  }
}

/** Moves an `AgentDefinition` through its lifecycle (§74) — the mechanical transition is `transitionAgentDefinition`'s job; this adds activation's validation gate and the audit trail. */
export async function transitionAgentDefinitionStatus(
  deps: AgentServiceDeps,
  ctx: TenantContext,
  id: string,
  status: AgentStatus,
): Promise<AgentDefinition> {
  authorize(ctx, 'agent.manage');

  const definition = await getAgentDefinition(deps, ctx, id);

  if (status === 'ACTIVE') {
    await assertCanActivate(deps, ctx, definition);
  }

  const transitioned = transitionAgentDefinition(definition, status, deps.clock.now());
  const saved = await deps.agents.agentDefinitions.update(ctx, transitioned);

  await recordAudit(
    deps,
    ctx,
    `agent.status_${status.toLowerCase()}`,
    'AgentDefinition',
    saved.id,
    `"${saved.name}" moved to ${status}`,
  );

  return saved;
}
