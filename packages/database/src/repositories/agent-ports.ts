import type { AgentDefinition, AgentStatus, SkillDefinition, TenantContext } from '@pulseos/domain';

/**
 * Repository interfaces for the AI workforce definition layer (§74,
 * Milestone 13). Every method is tenant-scoped, same convention as
 * `ai-ports.ts` — there is no legitimate reason to read a definition
 * before a `TenantContext` exists.
 */

export interface AgentDefinitionRepository {
  create(ctx: TenantContext, definition: AgentDefinition): Promise<AgentDefinition>;
  findById(ctx: TenantContext, id: string): Promise<AgentDefinition | null>;
  update(ctx: TenantContext, definition: AgentDefinition): Promise<AgentDefinition>;
  listByOrganization(ctx: TenantContext, status?: AgentStatus): Promise<readonly AgentDefinition[]>;
}

export interface SkillDefinitionRepository {
  create(ctx: TenantContext, skill: SkillDefinition): Promise<SkillDefinition>;
  findById(ctx: TenantContext, id: string): Promise<SkillDefinition | null>;
  update(ctx: TenantContext, skill: SkillDefinition): Promise<SkillDefinition>;
  listByOrganization(ctx: TenantContext): Promise<readonly SkillDefinition[]>;
}

export interface AgentRepositories {
  agentDefinitions: AgentDefinitionRepository;
  skillDefinitions: SkillDefinitionRepository;
}
