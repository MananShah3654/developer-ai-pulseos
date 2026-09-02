import { conflictError } from '@pulseos/shared';

import type { IntegrationProvider } from './integration';
import { assertNonEmptyString } from './validation';

/**
 * `AgentDefinition` (§74, Milestone 13) — a governed, versioned
 * *configuration record* for an AI employee: name, instructions, assigned
 * skills, permissions, budget. It is not a new execution engine — every
 * `AgentRun` a definition eventually produces (Milestone 14+) still goes
 * through the same §18 contract, `classifyAction`, and `Approval`/
 * `AuditLogEntry` machinery every other agent path already uses.
 */

export const AGENT_STATUSES = ['DRAFT', 'TESTING', 'ACTIVE', 'PAUSED', 'RETIRED'] as const;
export type AgentStatus = (typeof AGENT_STATUSES)[number];

export function isAgentStatus(value: unknown): value is AgentStatus {
  return typeof value === 'string' && (AGENT_STATUSES as readonly string[]).includes(value);
}

export interface AgentBudget {
  readonly maxRequestsPerDay: number | null;
  readonly maxCostUsdPerMonth: number | null;
}

export interface AgentKnowledgeScope {
  readonly projectIds: readonly string[];
}

export interface AgentDefinition {
  readonly id: string;
  readonly organizationId: string;
  readonly name: string;
  /** Which seed template this started from, if any — informational only, never re-validated against the template later. */
  readonly roleTemplate: string | null;
  readonly version: number;
  readonly status: AgentStatus;
  readonly instructions: string;
  readonly skillIds: readonly string[];
  /**
   * Plain strings, not `Permission` — `@pulseos/domain` cannot depend on
   * `@pulseos/auth` (the dependency runs the other way). Validated as real,
   * actor-held permissions at the application layer, the same boundary
   * where `Permission` and every other domain entity already meet.
   */
  readonly permissions: readonly string[];
  readonly knowledgeScope: AgentKnowledgeScope;
  /** This definition's own connector needs, plus every assigned skill's — the union is computed and checked at activation time. */
  readonly requiredConnectors: readonly IntegrationProvider[];
  readonly budget: AgentBudget;
  /** The human who owns/supervises this employee — distinct from `createdByUserId`, which never changes. */
  readonly managerId: string | null;
  readonly modelProvider: string;
  readonly createdByUserId: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

/**
 * `RETIRED` is terminal — deliberately, unlike `WorkItem`'s reopenable
 * `CANCELLED`. Retiring a governed employee configuration is a considered
 * decommission; the way back is a new version, not an "unretire."
 */
const ALLOWED_AGENT_TRANSITIONS: Record<AgentStatus, readonly AgentStatus[]> = {
  DRAFT: ['TESTING', 'RETIRED'],
  TESTING: ['ACTIVE', 'DRAFT', 'RETIRED'],
  ACTIVE: ['PAUSED', 'RETIRED'],
  PAUSED: ['ACTIVE', 'RETIRED'],
  RETIRED: [],
};

export function allowedAgentTransitionsFrom(status: AgentStatus): readonly AgentStatus[] {
  return ALLOWED_AGENT_TRANSITIONS[status];
}

export interface CreateAgentDefinitionInput {
  id: string;
  organizationId: string;
  name: string;
  roleTemplate?: string | null;
  instructions?: string;
  skillIds?: readonly string[];
  permissions?: readonly string[];
  knowledgeScope?: AgentKnowledgeScope;
  requiredConnectors?: readonly IntegrationProvider[];
  budget?: AgentBudget;
  managerId?: string | null;
  modelProvider: string;
  createdByUserId: string;
  now: Date;
}

const DEFAULT_BUDGET: AgentBudget = { maxRequestsPerDay: null, maxCostUsdPerMonth: null };

export function createAgentDefinition({
  id,
  organizationId,
  name,
  roleTemplate = null,
  instructions = '',
  skillIds = [],
  permissions = [],
  knowledgeScope = { projectIds: [] },
  requiredConnectors = [],
  budget = DEFAULT_BUDGET,
  managerId = null,
  modelProvider,
  createdByUserId,
  now,
}: CreateAgentDefinitionInput): AgentDefinition {
  return {
    id,
    organizationId,
    name: assertNonEmptyString(name, 'Agent name', { min: 2, max: 100 }),
    roleTemplate,
    version: 1,
    status: 'DRAFT',
    instructions: instructions.trim(),
    skillIds,
    permissions,
    knowledgeScope,
    requiredConnectors,
    budget,
    managerId,
    modelProvider,
    createdByUserId,
    createdAt: now,
    updatedAt: now,
  };
}

export interface UpdateAgentDefinitionInput {
  name?: string;
  instructions?: string;
  skillIds?: readonly string[];
  permissions?: readonly string[];
  knowledgeScope?: AgentKnowledgeScope;
  requiredConnectors?: readonly IntegrationProvider[];
  budget?: AgentBudget;
  managerId?: string | null;
}

/**
 * Edits a definition still in `DRAFT` or `TESTING` — bumps its version. An
 * `ACTIVE`/`PAUSED` definition must be paused back to `DRAFT` first (as a
 * fresh version) rather than mutated in place while live: the same
 * reasoning §57 gives for versioned prompts applies here — a running
 * configuration must never silently change under an in-flight run.
 */
export function updateAgentDefinition(
  definition: AgentDefinition,
  input: UpdateAgentDefinitionInput,
  now: Date,
): AgentDefinition {
  if (definition.status !== 'DRAFT' && definition.status !== 'TESTING') {
    throw conflictError(
      `Agent definition ${definition.id} is not editable in status ${definition.status}`,
      {
        code: 'agent_definition.not_editable',
        details: { agentDefinitionId: definition.id, status: definition.status },
      },
    );
  }

  return {
    ...definition,
    ...(input.name === undefined
      ? {}
      : { name: assertNonEmptyString(input.name, 'Agent name', { min: 2, max: 100 }) }),
    ...(input.instructions === undefined ? {} : { instructions: input.instructions.trim() }),
    ...(input.skillIds === undefined ? {} : { skillIds: input.skillIds }),
    ...(input.permissions === undefined ? {} : { permissions: input.permissions }),
    ...(input.knowledgeScope === undefined ? {} : { knowledgeScope: input.knowledgeScope }),
    ...(input.requiredConnectors === undefined ? {} : { requiredConnectors: input.requiredConnectors }),
    ...(input.budget === undefined ? {} : { budget: input.budget }),
    ...(input.managerId === undefined ? {} : { managerId: input.managerId }),
    version: definition.version + 1,
    updatedAt: now,
  };
}

/**
 * The mechanical transition only — enforced against the fixed table above,
 * the same way `transitionWorkItem` is. Activation's *validation* (skills
 * exist, permissions are within the actor's own, connectors are connected)
 * is not a pure function of the definition alone — it needs repository
 * lookups — so it lives in the application layer's `activateAgentDefinition`
 * and calls this only once every check has already passed.
 */
export function transitionAgentDefinition(
  definition: AgentDefinition,
  status: AgentStatus,
  now: Date,
): AgentDefinition {
  if (!ALLOWED_AGENT_TRANSITIONS[definition.status].includes(status)) {
    throw conflictError(
      `Agent definition ${definition.id} cannot move from ${definition.status} to ${status}`,
      {
        code: 'agent_definition.invalid_transition',
        details: {
          agentDefinitionId: definition.id,
          from: definition.status,
          to: status,
          allowed: ALLOWED_AGENT_TRANSITIONS[definition.status],
        },
      },
    );
  }

  return { ...definition, status, updatedAt: now };
}
