import type { AgentDefinition, AgentStatus, SkillDefinition, TenantContext } from '@pulseos/domain';

import type {
  AgentDefinitionRepository,
  AgentRepositories,
  SkillDefinitionRepository,
} from '../repositories/agent-ports';
import { InMemoryTenantStore } from './in-memory-work-repositories';

/** In-memory AI workforce definition repositories (§74). TEST AND LOCAL DEVELOPMENT ONLY. */

export class InMemoryAgentDefinitionRepository
  extends InMemoryTenantStore<AgentDefinition>
  implements AgentDefinitionRepository
{
  constructor() {
    super('agentDefinition');
  }

  async listByOrganization(
    ctx: TenantContext,
    status?: AgentStatus,
  ): Promise<readonly AgentDefinition[]> {
    return this.all(ctx)
      .filter((definition) => status === undefined || definition.status === status)
      .sort((left, right) => right.updatedAt.getTime() - left.updatedAt.getTime());
  }
}

export class InMemorySkillDefinitionRepository
  extends InMemoryTenantStore<SkillDefinition>
  implements SkillDefinitionRepository
{
  constructor() {
    super('skillDefinition');
  }

  async listByOrganization(ctx: TenantContext): Promise<readonly SkillDefinition[]> {
    return this.all(ctx).sort((left, right) => left.name.localeCompare(right.name));
  }
}

export function createInMemoryAgentRepositories(): AgentRepositories {
  return {
    agentDefinitions: new InMemoryAgentDefinitionRepository(),
    skillDefinitions: new InMemorySkillDefinitionRepository(),
  };
}
