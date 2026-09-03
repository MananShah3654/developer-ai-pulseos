import { recordOutcomeForContext } from '@pulseos/application';
import { isOutcomeResult } from '@pulseos/domain';
import { validationError } from '@pulseos/shared';
import { NextResponse } from 'next/server';

import { withErrorHandling } from '@/server/api-error';
import { getServiceDeps } from '@/server/deps';
import { enforceRateLimit } from '@/server/rate-limit';
import { requireTenantContext } from '@/server/request-context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteParams {
  params: Promise<{ slug: string; workItemId: string }>;
}

/** Records whether delivered work achieved its intended business result (§78, Milestone 17). */
export const POST = withErrorHandling(async (request: Request, { params }: RouteParams) => {
  const { slug, workItemId } = await params;
  const { ctx } = await requireTenantContext(slug);
  await enforceRateLimit(ctx, 'WRITE');

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const description = body?.['description'];
  const result = body?.['result'];
  const releaseId = body?.['releaseId'];

  if (typeof description !== 'string' || description.trim().length === 0) {
    throw validationError('description is required', { code: 'outcome.description_required' });
  }
  if (!isOutcomeResult(result)) {
    throw validationError(`Invalid result: ${JSON.stringify(result)}`, { code: 'outcome.result_invalid' });
  }
  if (releaseId !== undefined && releaseId !== null && typeof releaseId !== 'string') {
    throw validationError('releaseId must be a string or null', { code: 'outcome.release_id_invalid' });
  }

  const outcome = await recordOutcomeForContext(getServiceDeps(), ctx, {
    workItemId,
    description,
    result,
    releaseId: releaseId ?? null,
  });

  return NextResponse.json({ outcome }, { status: 201 });
});
