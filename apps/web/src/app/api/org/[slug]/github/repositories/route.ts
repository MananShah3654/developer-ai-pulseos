import { trackGitHubRepository } from '@pulseos/application';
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
  const owner = body?.['owner'];
  const name = body?.['name'];
  const defaultBranch = body?.['defaultBranch'];
  const url = body?.['url'];

  if (
    typeof owner !== 'string' ||
    typeof name !== 'string' ||
    typeof defaultBranch !== 'string' ||
    typeof url !== 'string'
  ) {
    throw validationError('Request body must contain owner, name, defaultBranch, and url strings', {
      code: 'github.repository_fields_missing',
      userMessage: 'Choose a repository to track.',
    });
  }

  const repository = await trackGitHubRepository(getServiceDeps(), ctx, {
    owner,
    name,
    defaultBranch,
    url,
  });

  return NextResponse.json({ id: repository.id, fullName: repository.fullName }, { status: 201 });
});
