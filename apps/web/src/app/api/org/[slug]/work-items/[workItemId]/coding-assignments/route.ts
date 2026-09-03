import { listCodingRunsForWorkItem } from '@pulseos/application';
import { startCodingAssignment } from '@pulseos/ai';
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

/** Every coding run ever started for this work item (§77, Milestone 16) — most recent first. */
export const GET = withErrorHandling(async (_request: Request, { params }: RouteParams) => {
  const { slug, workItemId } = await params;
  const { ctx } = await requireTenantContext(slug);

  const runs = await listCodingRunsForWorkItem(getServiceDeps(), ctx, workItemId);

  return NextResponse.json({ codingRuns: runs });
});

/** Assigns a Developer Agent to this work item — provisions, applies, validates, and pushes a branch, then pauses for approval before the pull request opens (§77). */
export const POST = withErrorHandling(async (request: Request, { params }: RouteParams) => {
  const { slug, workItemId } = await params;
  const { ctx } = await requireTenantContext(slug);
  await enforceRateLimit(ctx, 'AI_ACTION');

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const agentDefinitionId = body?.['agentDefinitionId'];
  const repositoryId = body?.['repositoryId'];

  if (typeof agentDefinitionId !== 'string' || typeof repositoryId !== 'string') {
    throw validationError('agentDefinitionId and repositoryId are required', {
      code: 'coding_run.assignment_invalid',
    });
  }

  const result = await startCodingAssignment(getServiceDeps(), ctx, {
    workItemId,
    agentDefinitionId,
    repositoryId,
  });

  return NextResponse.json(
    {
      agentRunId: result.agentRun.id,
      codingRun: result.codingRun,
      plan: result.plan,
    },
    { status: 201 },
  );
});
