import { createOrganizationForUser, ensureUserForIdentity } from '@pulseos/application';
import { validationError } from '@pulseos/shared';
import { NextResponse } from 'next/server';

import { withErrorHandling } from '@/server/api-error';
import { getServiceDeps } from '@/server/deps';
import { getMyOrganizations, requireIdentity } from '@/server/request-context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Organizations the signed-in user is an active member of. */
export const GET = withErrorHandling(async () => {
  const organizations = await getMyOrganizations();

  return NextResponse.json({
    organizations: organizations.map(({ organization, role }) => ({
      id: organization.id,
      name: organization.name,
      slug: organization.slug,
      role,
    })),
  });
});

/**
 * Creates an organization with the caller as OWNER.
 *
 * No permission check: permissions only have meaning inside an organization,
 * and any authenticated user may create one.
 */
export const POST = withErrorHandling(async (request: Request) => {
  const identity = await requireIdentity();
  const deps = getServiceDeps();

  const body: unknown = await request.json().catch(() => null);
  const name = (body as { name?: unknown } | null)?.name;
  const slug = (body as { slug?: unknown } | null)?.slug;

  if (typeof name !== 'string') {
    throw validationError('Request body must contain a name string', {
      code: 'organization.name_missing',
      userMessage: 'Enter a name for your organization.',
    });
  }

  const user = await ensureUserForIdentity(deps, identity);

  const { organization } = await createOrganizationForUser(deps, user, {
    name,
    ...(typeof slug === 'string' && slug.length > 0 ? { slug } : {}),
  });

  return NextResponse.json(
    { id: organization.id, name: organization.name, slug: organization.slug },
    { status: 201 },
  );
});
