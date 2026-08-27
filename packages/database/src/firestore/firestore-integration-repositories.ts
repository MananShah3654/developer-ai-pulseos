import type {
  IntegrationAccount,
  IntegrationProvider,
  JiraIssueSnapshot,
  JiraProjectMapping,
  TenantContext,
} from '@pulseos/domain';
import type { Firestore } from 'firebase-admin/firestore';

import type {
  IntegrationAccountRepository,
  IntegrationRepositories,
  JiraIssueSnapshotRepository,
  JiraProjectMappingRepository,
} from '../repositories/integration-ports';
import { getFirestoreDb, INTEGRATION_COLLECTIONS } from './firestore-client';
import { FirestoreTenantStore } from './firestore-work-repositories';
import {
  integrationAccountConverter,
  jiraIssueSnapshotConverter,
  jiraProjectMappingConverter,
} from './integration-converters';

/** Firestore external-integration repositories (§10, §26). Same isolation guarantees as `firestore-work-repositories.ts`. */

export class FirestoreIntegrationAccountRepository
  extends FirestoreTenantStore<IntegrationAccount>
  implements IntegrationAccountRepository
{
  constructor(db: Firestore) {
    super(
      db,
      INTEGRATION_COLLECTIONS.integrationAccounts,
      integrationAccountConverter,
      'integrationAccount',
    );
  }

  async findByProvider(
    ctx: TenantContext,
    provider: IntegrationProvider,
  ): Promise<IntegrationAccount | null> {
    const [account] = await this.runQuery(
      this.scoped(ctx).where('provider', '==', provider).limit(1),
    );

    return account ?? null;
  }
}

export class FirestoreJiraProjectMappingRepository
  extends FirestoreTenantStore<JiraProjectMapping>
  implements JiraProjectMappingRepository
{
  constructor(db: Firestore) {
    super(
      db,
      INTEGRATION_COLLECTIONS.jiraProjectMappings,
      jiraProjectMappingConverter,
      'jiraProjectMapping',
    );
  }

  async findByProjectId(ctx: TenantContext, projectId: string): Promise<JiraProjectMapping | null> {
    const [mapping] = await this.runQuery(
      this.scoped(ctx).where('projectId', '==', projectId).limit(1),
    );

    return mapping ?? null;
  }

  async listByOrganization(ctx: TenantContext): Promise<readonly JiraProjectMapping[]> {
    return this.runQuery(this.scoped(ctx));
  }
}

export class FirestoreJiraIssueSnapshotRepository
  extends FirestoreTenantStore<JiraIssueSnapshot>
  implements JiraIssueSnapshotRepository
{
  constructor(db: Firestore) {
    super(
      db,
      INTEGRATION_COLLECTIONS.jiraIssueSnapshots,
      jiraIssueSnapshotConverter,
      'jiraIssueSnapshot',
    );
  }

  async findByWorkItemId(
    ctx: TenantContext,
    workItemId: string,
  ): Promise<JiraIssueSnapshot | null> {
    const [snapshot] = await this.runQuery(
      this.scoped(ctx).where('workItemId', '==', workItemId).limit(1),
    );

    return snapshot ?? null;
  }
}

export function createFirestoreIntegrationRepositories(
  db: Firestore = getFirestoreDb(),
): IntegrationRepositories {
  return {
    integrationAccounts: new FirestoreIntegrationAccountRepository(db),
    jiraProjectMappings: new FirestoreJiraProjectMappingRepository(db),
    jiraIssueSnapshots: new FirestoreJiraIssueSnapshotRepository(db),
  };
}
