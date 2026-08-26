import { assertNonEmptyString } from './validation';

/** A release within a project (§10). */

export const RELEASE_STATUSES = ['PLANNED', 'IN_PROGRESS', 'RELEASED', 'CANCELLED'] as const;
export type ReleaseStatus = (typeof RELEASE_STATUSES)[number];

export interface Release {
  readonly id: string;
  readonly organizationId: string;
  readonly projectId: string;
  readonly name: string;
  readonly version: string;
  readonly status: ReleaseStatus;
  readonly targetDate: Date | null;
  readonly releasedAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface CreateReleaseInput {
  id: string;
  organizationId: string;
  projectId: string;
  name: string;
  version: string;
  targetDate?: Date | null;
  now: Date;
}

export function createRelease({
  id,
  organizationId,
  projectId,
  name,
  version,
  targetDate = null,
  now,
}: CreateReleaseInput): Release {
  return {
    id,
    organizationId,
    projectId,
    name: assertNonEmptyString(name, 'Release name', { min: 1, max: 80 }),
    version: assertNonEmptyString(version, 'Release version', { min: 1, max: 40 }),
    status: 'PLANNED',
    targetDate,
    releasedAt: null,
    createdAt: now,
    updatedAt: now,
  };
}

export function markReleaseReleased(release: Release, now: Date): Release {
  return { ...release, status: 'RELEASED', releasedAt: now, updatedAt: now };
}
