import { createProjectForContext, listProjects } from '@pulseos/application';
import { validationError } from '@pulseos/shared';
import { NextResponse } from 'next/server';

import { withErrorHandling } from '@/server/api-error';
import { getServiceDeps } from '@/server/deps';
import { enforceRateLimit } from '@/server/rate-limit';
import { requireTenantContext } from '@/server/request-context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteParams {
  params: Promise<{ slug: string }>;
}

export const GET = withErrorHandling(async (_request: Request, { params }: RouteParams) => {
  const { slug } = await params;
  const { ctx } = await requireTenantContext(slug);

  const projects = await listProjects(getServiceDeps(), ctx);

  return NextResponse.json({
    projects: projects.map((project) => ({
      id: project.id,
      name: project.name,
      key: project.key,
      description: project.description,
      status: project.status,
    })),
  });
});

export const POST = withErrorHandling(async (request: Request, { params }: RouteParams) => {
  const { slug } = await params;
  const { ctx } = await requireTenantContext(slug);
  await enforceRateLimit(ctx, 'WRITE');

  const body: unknown = await request.json().catch(() => null);
  const name = (body as { name?: unknown } | null)?.name;
  const key = (body as { key?: unknown } | null)?.key;

  if (typeof name !== 'string') {
    throw validationError('Request body must contain a name string', {
      code: 'project.name_missing',
      userMessage: 'Enter a project name.',
    });
  }

  const project = await createProjectForContext(getServiceDeps(), ctx, {
    name,
    ...(typeof key === 'string' && key.length > 0 ? { key } : {}),
  });

  return NextResponse.json(
    { id: project.id, name: project.name, key: project.key },
    { status: 201 },
  );
});
