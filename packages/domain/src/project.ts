import { validationError } from '@pulseos/shared';

import type { Role } from './role';
import { assertNonEmptyString } from './validation';

/**
 * A project inside an organization (§10).
 *
 * Tenant-owned: every query for one is scoped by `organizationId`, and the
 * repositories enforce it.
 */

export const PROJECT_STATUSES = ['ACTIVE', 'ARCHIVED'] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export interface Project {
  readonly id: string;
  readonly organizationId: string;
  readonly name: string;
  readonly key: string;
  readonly description: string | null;
  readonly status: ProjectStatus;
  readonly createdByUserId: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

/**
 * Membership of a project, distinct from membership of the organization.
 *
 * Organization role decides what someone may do; project membership decides
 * which projects they work on. Milestone 2 keeps project-level permissions
 * out of `authorize()` deliberately — adding a second, parallel permission
 * system before there is a need would be the wrong kind of generality.
 */
export interface ProjectMember {
  readonly id: string;
  readonly organizationId: string;
  readonly projectId: string;
  readonly userId: string;
  readonly role: Role;
  readonly createdAt: Date;
}

const PROJECT_KEY_PATTERN = /^[A-Z][A-Z0-9]{1,9}$/;

export function projectKeyFromName(name: string): string {
  const letters = name
    .toUpperCase()
    .replaceAll(/[^A-Z0-9\s]/g, '')
    .trim()
    .split(/\s+/)
    .filter((word) => word.length > 0);

  const candidate =
    letters.length > 1
      ? letters.map((word) => word[0]).join('')
      : (letters[0] ?? 'PROJ').slice(0, 4);

  const normalized = candidate.slice(0, 10).replace(/^[^A-Z]+/, '');

  return normalized.length >= 2 ? normalized : 'PROJ';
}

export function assertValidProjectKey(value: string): string {
  const key = value.trim().toUpperCase();

  if (!PROJECT_KEY_PATTERN.test(key)) {
    throw validationError(`Invalid project key: ${JSON.stringify(value)}`, {
      code: 'project.key_invalid',
      userMessage:
        'A project key must be 2-10 characters, start with a letter, and use only capital letters and numbers.',
    });
  }

  return key;
}

export interface CreateProjectInput {
  id: string;
  organizationId: string;
  name: string;
  key?: string;
  description?: string | null;
  createdByUserId: string;
  now: Date;
}

export function createProject({
  id,
  organizationId,
  name,
  key,
  description = null,
  createdByUserId,
  now,
}: CreateProjectInput): Project {
  const validName = assertNonEmptyString(name, 'Project name', { min: 2, max: 80 });

  return {
    id,
    organizationId,
    name: validName,
    key: assertValidProjectKey(key ?? projectKeyFromName(validName)),
    description: description === null ? null : description.trim(),
    status: 'ACTIVE',
    createdByUserId,
    createdAt: now,
    updatedAt: now,
  };
}

export function archiveProject(project: Project, now: Date): Project {
  return project.status === 'ARCHIVED'
    ? project
    : { ...project, status: 'ARCHIVED', updatedAt: now };
}

export function restoreProject(project: Project, now: Date): Project {
  return project.status === 'ACTIVE' ? project : { ...project, status: 'ACTIVE', updatedAt: now };
}

export interface CreateProjectMemberInput {
  id: string;
  organizationId: string;
  projectId: string;
  userId: string;
  role: Role;
  now: Date;
}

export function createProjectMember({
  id,
  organizationId,
  projectId,
  userId,
  role,
  now,
}: CreateProjectMemberInput): ProjectMember {
  return { id, organizationId, projectId, userId, role, createdAt: now };
}
