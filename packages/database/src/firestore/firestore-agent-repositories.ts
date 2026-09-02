import type { AgentDefinition, AgentStatus, SkillDefinition, TenantContext } from '@pulseos/domain';
import type { Firestore } from 'firebase-admin/firestore';

import type {
  AgentDefinitionRepository,
  AgentRepositories,
  SkillDefinitionRepository,
} from '../repositories/agent-ports';
import { agentDefinitionConverter, skillDefinitionConverter } from './agent-converters';
import { AGENT_COLLECTIONS, getFirestoreDb } from './firestore-client';
import { FirestoreTenantStore } from './firestore-work-repositories';

/** Firestore AI workforce definition repositories (§74). Same isolation guarantees as `firestore-ai-repositories.ts`. */

export class FirestoreAgentDefinitionRepository
  extends FirestoreTenantStore<AgentDefinition>
  implements AgentDefinitionRepository
{
  constructor(db: Firestore) {
    super(db, AGENT_COLLECTIONS.agentDefinitions, agentDefinitionConverter, 'agentDefinition');
  }

  async listByOrganization(
    ctx: TenantContext,
    status?: AgentStatus,
  ): Promise<readonly AgentDefinition[]> {
    let query = this.scoped(ctx).orderBy('updatedAt', 'desc');
    if (status !== undefined) query = query.where('status', '==', status);

    return this.runQuery(query);
  }
}

export class FirestoreSkillDefinitionRepository
  extends FirestoreTenantStore<SkillDefinition>
  implements SkillDefinitionRepository
{
  constructor(db: Firestore) {
    super(db, AGENT_COLLECTIONS.skillDefinitions, skillDefinitionConverter, 'skillDefinition');
  }

  async listByOrganization(ctx: TenantContext): Promise<readonly SkillDefinition[]> {
    return this.runQuery(this.scoped(ctx).orderBy('name', 'asc'));
  }
}

export function createFirestoreAgentRepositories(db: Firestore = getFirestoreDb()): AgentRepositories {
  return {
    agentDefinitions: new FirestoreAgentDefinitionRepository(db),
    skillDefinitions: new FirestoreSkillDefinitionRepository(db),
  };
}
