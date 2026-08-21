import { validationError } from '@pulseos/shared';

import { assertNonEmptyString } from './validation';

export interface Organization {
  readonly id: string;
  readonly name: string;
  /** URL-safe identifier. Unique across the platform. */
  readonly slug: string;
  readonly createdByUserId: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;

/**
 * Slugs that must never belong to an organization, because a tenant slug
 * appears as a URL path segment and would otherwise shadow a platform route.
 */
export const RESERVED_SLUGS: ReadonlySet<string> = new Set([
  'api',
  'admin',
  'app',
  'auth',
  'login',
  'logout',
  'signup',
  'signin',
  'org',
  'organizations',
  'settings',
  'invite',
  'invitations',
  'health',
  'static',
  'public',
  'docs',
  'new',
  '_next',
]);

export function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
}

export function assertValidSlug(value: string): string {
  const slug = value.trim().toLowerCase();

  if (!SLUG_PATTERN.test(slug)) {
    throw validationError(`Invalid organization slug: ${JSON.stringify(value)}`, {
      code: 'organization.slug_invalid',
      userMessage:
        'Organization URL may use lowercase letters, numbers and hyphens, and must start and end with a letter or number.',
    });
  }

  if (RESERVED_SLUGS.has(slug)) {
    throw validationError(`Reserved organization slug: ${slug}`, {
      code: 'organization.slug_reserved',
      userMessage: 'That organization URL is reserved. Please choose another.',
    });
  }

  return slug;
}

export interface CreateOrganizationInput {
  id: string;
  name: string;
  /** Derived from the name when omitted. */
  slug?: string;
  createdByUserId: string;
  now: Date;
}

export function createOrganization({
  id,
  name,
  slug,
  createdByUserId,
  now,
}: CreateOrganizationInput): Organization {
  const validName = assertNonEmptyString(name, 'Organization name', { min: 2, max: 80 });
  const candidateSlug = slug === undefined ? slugify(validName) : slug;

  return {
    id,
    name: validName,
    slug: assertValidSlug(candidateSlug),
    createdByUserId,
    createdAt: now,
    updatedAt: now,
  };
}

export function renameOrganization(
  organization: Organization,
  name: string,
  now: Date,
): Organization {
  return {
    ...organization,
    name: assertNonEmptyString(name, 'Organization name', { min: 2, max: 80 }),
    updatedAt: now,
  };
}
