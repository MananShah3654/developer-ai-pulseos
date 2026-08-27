import type {
  GitHubEvent,
  GitHubEventResult,
  GitHubRepository,
  PullRequestSnapshot,
  PullRequestState,
} from '@pulseos/domain';
import { Timestamp } from 'firebase-admin/firestore';

/** Domain <-> Firestore mapping for GitHub integration (§28, §29, §50). */

type Doc = Record<string, unknown>;

function toDate(value: unknown, field: string): Date {
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;

  throw new Error(`Expected a timestamp for ${field}, received ${typeof value}`);
}

function requireString(value: unknown, field: string): string {
  if (typeof value !== 'string') {
    throw new Error(`Expected a string for ${field}, received ${typeof value}`);
  }
  return value;
}

function optionalString(value: unknown): string | null {
  return value === null || value === undefined ? null : String(value);
}

function requireNumber(value: unknown, field: string): number {
  if (typeof value !== 'number') {
    throw new Error(`Expected a number for ${field}, received ${typeof value}`);
  }
  return value;
}

export const githubRepositoryConverter = {
  toDoc(repository: GitHubRepository): Doc {
    return {
      organizationId: repository.organizationId,
      integrationAccountId: repository.integrationAccountId,
      owner: repository.owner,
      name: repository.name,
      fullName: repository.fullName,
      defaultBranch: repository.defaultBranch,
      url: repository.url,
      connectedAt: Timestamp.fromDate(repository.connectedAt),
      createdAt: Timestamp.fromDate(repository.createdAt),
      updatedAt: Timestamp.fromDate(repository.updatedAt),
    };
  },

  fromDoc(id: string, doc: Doc): GitHubRepository {
    return {
      id,
      organizationId: requireString(doc['organizationId'], 'githubRepository.organizationId'),
      integrationAccountId: requireString(
        doc['integrationAccountId'],
        'githubRepository.integrationAccountId',
      ),
      owner: requireString(doc['owner'], 'githubRepository.owner'),
      name: requireString(doc['name'], 'githubRepository.name'),
      fullName: requireString(doc['fullName'], 'githubRepository.fullName'),
      defaultBranch: requireString(doc['defaultBranch'], 'githubRepository.defaultBranch'),
      url: requireString(doc['url'], 'githubRepository.url'),
      connectedAt: toDate(doc['connectedAt'], 'githubRepository.connectedAt'),
      createdAt: toDate(doc['createdAt'], 'githubRepository.createdAt'),
      updatedAt: toDate(doc['updatedAt'], 'githubRepository.updatedAt'),
    };
  },
};

export const githubEventConverter = {
  toDoc(event: GitHubEvent): Doc {
    return {
      organizationId: event.organizationId,
      deliveryId: event.deliveryId,
      eventType: event.eventType,
      action: event.action,
      repositoryFullName: event.repositoryFullName,
      result: event.result,
      detail: event.detail,
      receivedAt: Timestamp.fromDate(event.receivedAt),
    };
  },

  fromDoc(id: string, doc: Doc): GitHubEvent {
    return {
      id,
      organizationId: requireString(doc['organizationId'], 'githubEvent.organizationId'),
      deliveryId: requireString(doc['deliveryId'], 'githubEvent.deliveryId'),
      eventType: requireString(doc['eventType'], 'githubEvent.eventType'),
      action: optionalString(doc['action']),
      repositoryFullName: requireString(
        doc['repositoryFullName'],
        'githubEvent.repositoryFullName',
      ),
      result: requireString(doc['result'], 'githubEvent.result') as GitHubEventResult,
      detail: optionalString(doc['detail']),
      receivedAt: toDate(doc['receivedAt'], 'githubEvent.receivedAt'),
    };
  },
};

export const pullRequestSnapshotConverter = {
  toDoc(snapshot: PullRequestSnapshot): Doc {
    return {
      organizationId: snapshot.organizationId,
      repositoryId: snapshot.repositoryId,
      number: snapshot.number,
      title: snapshot.title,
      url: snapshot.url,
      state: snapshot.state,
      headBranch: snapshot.headBranch,
      authorLogin: snapshot.authorLogin,
      lastSyncedAt: Timestamp.fromDate(snapshot.lastSyncedAt),
      createdAt: Timestamp.fromDate(snapshot.createdAt),
      updatedAt: Timestamp.fromDate(snapshot.updatedAt),
    };
  },

  fromDoc(id: string, doc: Doc): PullRequestSnapshot {
    return {
      id,
      organizationId: requireString(doc['organizationId'], 'pullRequestSnapshot.organizationId'),
      repositoryId: requireString(doc['repositoryId'], 'pullRequestSnapshot.repositoryId'),
      number: requireNumber(doc['number'], 'pullRequestSnapshot.number'),
      title: requireString(doc['title'], 'pullRequestSnapshot.title'),
      url: requireString(doc['url'], 'pullRequestSnapshot.url'),
      state: requireString(doc['state'], 'pullRequestSnapshot.state') as PullRequestState,
      headBranch: requireString(doc['headBranch'], 'pullRequestSnapshot.headBranch'),
      authorLogin: requireString(doc['authorLogin'], 'pullRequestSnapshot.authorLogin'),
      lastSyncedAt: toDate(doc['lastSyncedAt'], 'pullRequestSnapshot.lastSyncedAt'),
      createdAt: toDate(doc['createdAt'], 'pullRequestSnapshot.createdAt'),
      updatedAt: toDate(doc['updatedAt'], 'pullRequestSnapshot.updatedAt'),
    };
  },
};
