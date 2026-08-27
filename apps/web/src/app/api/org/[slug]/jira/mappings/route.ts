import { mapProjectToJira } from '@pulseos/application';
import { validationError } from '@pulseos/shared';
import { NextResponse } from 'next/server';

import { withErrorHandling } from '@/server/api-error';
import { getServiceDeps } from '@/server/deps';
import { requireTenantContext } from '@/server/request-context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteParams {
  params: Promise<{ slug: string }>;
}

export const POST = withErrorHandling(async (request: Request, { params }: RouteParams) => {
  const { slug } = await params;
  const { ctx } = await requireTenantContext(slug);

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const projectId = body?.['projectId'];
  const jiraProjectKey = body?.['jiraProjectKey'];

  if (typeof projectId !== 'string' || typeof jiraProjectKey !== 'string') {
    throw validationError('Request body must contain projectId and jiraProjectKey strings', {
      code: 'jira.mapping_fields_missing',
      userMessage: 'Choose a project and enter a Jira project key.',
    });
  }

  const mapping = await mapProjectToJira(getServiceDeps(), ctx, { projectId, jiraProjectKey });

  return NextResponse.json(
    { id: mapping.id, projectId: mapping.projectId, jiraProjectKey: mapping.jiraProjectKey },
    { status: 201 },
  );
});
