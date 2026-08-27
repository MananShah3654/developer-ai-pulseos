import type {
  GitHubEvent,
  GitHubRepository,
  PullRequestSnapshot,
  TenantContext,
} from '@pulseos/domain';
import type { Firestore } from 'firebase-admin/firestore';

import type {
  GitHubEventRepository,
  GitHubRepositories,
  GitHubRepositoryRepository,
  PullRequestSnapshotRepository,
} from '../repositories/github-ports';
import { GITHUB_COLLECTIONS, getFirestoreDb } from './firestore-client';
import { FirestoreTenantStore } from './firestore-work-repositories';
import {
  githubEventConverter,
  githubRepositoryConverter,
  pullRequestSnapshotConverter,
} from './github-converters';

/** Firestore GitHub repositories (§28, §29, §50). Same isolation guarantees as `firestore-work-repositories.ts`. */

export class FirestoreGitHubRepositoryRepository
  extends FirestoreTenantStore<GitHubRepository>
  implements GitHubRepositoryRepository
{
  constructor(db: Firestore) {
    super(db, GITHUB_COLLECTIONS.githubRepositories, githubRepositoryConverter, 'githubRepository');
  }

  async listByOrganization(ctx: TenantContext): Promise<readonly GitHubRepository[]> {
    return this.runQuery(this.scoped(ctx));
  }

  async findByFullName(fullName: string): Promise<GitHubRepository | null> {
    const results = await this.db
      .collection(GITHUB_COLLECTIONS.githubRepositories)
      .where('fullName', '==', fullName)
      .limit(1)
      .get();

    const [doc] = results.docs;
    return doc === undefined ? null : githubRepositoryConverter.fromDoc(doc.id, doc.data());
  }
}

export class FirestoreGitHubEventRepository
  extends FirestoreTenantStore<GitHubEvent>
  implements GitHubEventRepository
{
  constructor(db: Firestore) {
    super(db, GITHUB_COLLECTIONS.githubEvents, githubEventConverter, 'githubEvent');
  }

  async findByDeliveryId(ctx: TenantContext, deliveryId: string): Promise<GitHubEvent | null> {
    const [event] = await this.runQuery(
      this.scoped(ctx).where('deliveryId', '==', deliveryId).limit(1),
    );

    return event ?? null;
  }
}

export class FirestorePullRequestSnapshotRepository
  extends FirestoreTenantStore<PullRequestSnapshot>
  implements PullRequestSnapshotRepository
{
  constructor(db: Firestore) {
    super(
      db,
      GITHUB_COLLECTIONS.pullRequestSnapshots,
      pullRequestSnapshotConverter,
      'pullRequestSnapshot',
    );
  }

  async listByOrganization(ctx: TenantContext): Promise<readonly PullRequestSnapshot[]> {
    return this.runQuery(this.scoped(ctx));
  }

  async findByRepositoryAndNumber(
    ctx: TenantContext,
    repositoryId: string,
    number: number,
  ): Promise<PullRequestSnapshot | null> {
    const [snapshot] = await this.runQuery(
      this.scoped(ctx)
        .where('repositoryId', '==', repositoryId)
        .where('number', '==', number)
        .limit(1),
    );

    return snapshot ?? null;
  }
}

export function createFirestoreGitHubRepositories(
  db: Firestore = getFirestoreDb(),
): GitHubRepositories {
  return {
    repositories: new FirestoreGitHubRepositoryRepository(db),
    events: new FirestoreGitHubEventRepository(db),
    pullRequestSnapshots: new FirestorePullRequestSnapshotRepository(db),
  };
}
