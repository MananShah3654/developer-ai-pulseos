import { authorize, isEmulated } from '@pulseos/auth';
import { listMembers, seedDemoData } from '@pulseos/application';
import { authorizationError } from '@pulseos/shared';
import { NextResponse } from 'next/server';

import { withErrorHandling } from '@/server/api-error';
import { getServiceDeps } from '@/server/deps';
import { requireTenantContext } from '@/server/request-context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteParams {
  params: Promise<{ slug: string }>;
}

/**
 * Seeds clearly-labeled demo data into the caller's organization (§59).
 *
 * Guarded twice, because a route that writes fixture data into a real tenant
 * is a data-integrity problem, not a convenience:
 *
 * 1. It refuses to run unless the Firebase emulators are configured, or
 *    ALLOW_DEMO_SEED is explicitly set. Production has neither.
 * 2. It still requires project.create in the caller's own organization, so it
 *    cannot be used to write into a tenant the caller does not administer.
 */
export const POST = withErrorHandling(async (_request: Request, { params }: RouteParams) => {
  if (!isEmulated() && process.env.ALLOW_DEMO_SEED !== 'true') {
    throw authorizationError('Demo seeding is disabled outside local development', {
      code: 'demo.seeding_disabled',
      userMessage: 'Demo data can only be added in local development.',
    });
  }

  const { slug } = await params;
  const { ctx } = await requireTenantContext(slug);
  const deps = getServiceDeps();

  authorize(ctx, 'project.create');

  // Assign seeded work to real members so a Developer signing in sees work of
  // their own rather than an empty page.
  const members = await listMembers(deps, ctx);
  const developerIds = members
    .filter((member) => member.userId !== ctx.userId)
    .map((member) => member.userId);

  const result = await seedDemoData(deps, ctx, developerIds);

  return NextResponse.json(
    {
      projectId: result.projectId,
      workItems: result.workItemIds.length,
      releaseId: result.releaseId,
      demo: true,
    },
    { status: 201 },
  );
});
