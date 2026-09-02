import type {
  AcceptanceCriterion,
  EvidenceReference,
  ExternalLink,
  Project,
  ProjectMember,
  Release,
  Requirement,
  WorkItem,
} from '@pulseos/domain';
import { Timestamp } from 'firebase-admin/firestore';

/**
 * Domain <-> Firestore mapping for the work system.
 *
 * Same contract as the identity converters: the Firestore SDK's types never
 * reach the domain layer, and the document id is the entity id rather than a
 * duplicated field.
 */

type Doc = Record<string, unknown>;

function toDate(value: unknown, field: string): Date {
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;

  throw new Error(`Expected a timestamp for ${field}, received ${typeof value}`);
}

function toOptionalDate(value: unknown, field: string): Date | null {
  return value === null || value === undefined ? null : toDate(value, field);
}

function toOptionalTimestamp(value: Date | null): Timestamp | null {
  return value === null ? null : Timestamp.fromDate(value);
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

/** Defaults to 0 rather than throwing — documents written before Milestone 11 never had this field. */
function numberOrZero(value: unknown): number {
  return typeof value === 'number' ? value : 0;
}

export const projectConverter = {
  toDoc(project: Project): Doc {
    return {
      organizationId: project.organizationId,
      name: project.name,
      key: project.key,
      description: project.description,
      status: project.status,
      createdByUserId: project.createdByUserId,
      createdAt: Timestamp.fromDate(project.createdAt),
      updatedAt: Timestamp.fromDate(project.updatedAt),
    };
  },

  fromDoc(id: string, doc: Doc): Project {
    return {
      id,
      organizationId: requireString(doc['organizationId'], 'project.organizationId'),
      name: requireString(doc['name'], 'project.name'),
      key: requireString(doc['key'], 'project.key'),
      description: optionalString(doc['description']),
      status: requireString(doc['status'], 'project.status') as Project['status'],
      createdByUserId: requireString(doc['createdByUserId'], 'project.createdByUserId'),
      createdAt: toDate(doc['createdAt'], 'project.createdAt'),
      updatedAt: toDate(doc['updatedAt'], 'project.updatedAt'),
    };
  },
};

export const projectMemberConverter = {
  toDoc(member: ProjectMember): Doc {
    return {
      organizationId: member.organizationId,
      projectId: member.projectId,
      userId: member.userId,
      role: member.role,
      createdAt: Timestamp.fromDate(member.createdAt),
    };
  },

  fromDoc(id: string, doc: Doc): ProjectMember {
    return {
      id,
      organizationId: requireString(doc['organizationId'], 'projectMember.organizationId'),
      projectId: requireString(doc['projectId'], 'projectMember.projectId'),
      userId: requireString(doc['userId'], 'projectMember.userId'),
      role: requireString(doc['role'], 'projectMember.role') as ProjectMember['role'],
      createdAt: toDate(doc['createdAt'], 'projectMember.createdAt'),
    };
  },
};

export const workItemConverter = {
  toDoc(workItem: WorkItem): Doc {
    return {
      organizationId: workItem.organizationId,
      projectId: workItem.projectId,
      type: workItem.type,
      title: workItem.title,
      description: workItem.description,
      status: workItem.status,
      priority: workItem.priority,
      assigneeId: workItem.assigneeId,
      reporterId: workItem.reporterId,
      dueAt: toOptionalTimestamp(workItem.dueAt),
      source: workItem.source,
      externalLinks: workItem.externalLinks.map((link) => ({ ...link })),
      failedTestCount: workItem.failedTestCount,
      createdAt: Timestamp.fromDate(workItem.createdAt),
      updatedAt: Timestamp.fromDate(workItem.updatedAt),
    };
  },

  fromDoc(id: string, doc: Doc): WorkItem {
    const links = Array.isArray(doc['externalLinks']) ? doc['externalLinks'] : [];

    return {
      id,
      organizationId: requireString(doc['organizationId'], 'workItem.organizationId'),
      projectId: requireString(doc['projectId'], 'workItem.projectId'),
      type: requireString(doc['type'], 'workItem.type') as WorkItem['type'],
      title: requireString(doc['title'], 'workItem.title'),
      description: optionalString(doc['description']),
      status: requireString(doc['status'], 'workItem.status') as WorkItem['status'],
      priority: requireString(doc['priority'], 'workItem.priority') as WorkItem['priority'],
      assigneeId: optionalString(doc['assigneeId']),
      reporterId: optionalString(doc['reporterId']),
      dueAt: toOptionalDate(doc['dueAt'], 'workItem.dueAt'),
      source: requireString(doc['source'], 'workItem.source') as WorkItem['source'],
      externalLinks: (links as ExternalLink[]).map((link) => ({
        type: link.type,
        externalId: link.externalId,
        url: link.url ?? null,
      })),
      failedTestCount: numberOrZero(doc['failedTestCount']),
      createdAt: toDate(doc['createdAt'], 'workItem.createdAt'),
      updatedAt: toDate(doc['updatedAt'], 'workItem.updatedAt'),
    };
  },
};

export const requirementConverter = {
  toDoc(requirement: Requirement): Doc {
    return {
      organizationId: requirement.organizationId,
      projectId: requirement.projectId,
      title: requirement.title,
      description: requirement.description,
      acceptanceCriteria: requirement.acceptanceCriteria.map((criterion) => ({ ...criterion })),
      evidence: requirement.evidence.map((reference) => ({ ...reference })),
      status: requirement.status,
      createdAt: Timestamp.fromDate(requirement.createdAt),
      updatedAt: Timestamp.fromDate(requirement.updatedAt),
    };
  },

  fromDoc(id: string, doc: Doc): Requirement {
    const criteria = Array.isArray(doc['acceptanceCriteria']) ? doc['acceptanceCriteria'] : [];
    const evidence = Array.isArray(doc['evidence']) ? doc['evidence'] : [];

    return {
      id,
      organizationId: requireString(doc['organizationId'], 'requirement.organizationId'),
      projectId: requireString(doc['projectId'], 'requirement.projectId'),
      title: requireString(doc['title'], 'requirement.title'),
      description: requireString(doc['description'], 'requirement.description'),
      acceptanceCriteria: criteria as AcceptanceCriterion[],
      evidence: evidence as EvidenceReference[],
      status: requireString(doc['status'], 'requirement.status') as Requirement['status'],
      createdAt: toDate(doc['createdAt'], 'requirement.createdAt'),
      updatedAt: toDate(doc['updatedAt'], 'requirement.updatedAt'),
    };
  },
};

export const releaseConverter = {
  toDoc(release: Release): Doc {
    return {
      organizationId: release.organizationId,
      projectId: release.projectId,
      name: release.name,
      version: release.version,
      status: release.status,
      targetDate: toOptionalTimestamp(release.targetDate),
      releasedAt: toOptionalTimestamp(release.releasedAt),
      createdAt: Timestamp.fromDate(release.createdAt),
      updatedAt: Timestamp.fromDate(release.updatedAt),
    };
  },

  fromDoc(id: string, doc: Doc): Release {
    return {
      id,
      organizationId: requireString(doc['organizationId'], 'release.organizationId'),
      projectId: requireString(doc['projectId'], 'release.projectId'),
      name: requireString(doc['name'], 'release.name'),
      version: requireString(doc['version'], 'release.version'),
      status: requireString(doc['status'], 'release.status') as Release['status'],
      targetDate: toOptionalDate(doc['targetDate'], 'release.targetDate'),
      releasedAt: toOptionalDate(doc['releasedAt'], 'release.releasedAt'),
      createdAt: toDate(doc['createdAt'], 'release.createdAt'),
      updatedAt: toDate(doc['updatedAt'], 'release.updatedAt'),
    };
  },
};
