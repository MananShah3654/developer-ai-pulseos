import { proposeJiraAction } from '@pulseos/ai';
import { validationError } from '@pulseos/shared';
import { NextResponse } from 'next/server';

import { withErrorHandling } from '@/server/api-error';
import { getServiceDeps } from '@/server/deps';
import { getJiraServiceForOrg } from '@/server/jira';
import { enforceRateLimit } from '@/server/rate-limit';
import { requireTenantContext } from '@/server/request-context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteParams {
  params: Promise<{ slug: string }>;
}

/** Proposes a Jira write. Always ends in a PENDING `Approval` — see `write-orchestrator.ts`. */
export const POST = withErrorHandling(async (request: Request, { params }: RouteParams) => {
  const { slug } = await params;
  const { ctx } = await requireTenantContext(slug);
  await enforceRateLimit(ctx, 'AI_ACTION');

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const projectId = body?.['projectId'];
  const payload = body?.['payload'];
  const targetWorkItemId = body?.['targetWorkItemId'];

  if (typeof projectId !== 'string' || payload === undefined || payload === null) {
    throw validationError('Request body must contain projectId and payload', {
      code: 'jira.propose_fields_missing',
      userMessage: 'Choose a project and fill in the Jira action details.',
    });
  }

  const deps = getServiceDeps();
  const jira = await getJiraServiceForOrg(ctx);

  const result = await proposeJiraAction({ ...deps, jira }, ctx, {
    projectId,
    targetWorkItemId: typeof targetWorkItemId === 'string' ? targetWorkItemId : null,
    payload,
  });

  return NextResponse.json(
    {
      agentRunId: result.agentRun.id,
      approval: { id: result.approval.id, status: result.approval.status },
      duplicates: result.duplicates,
    },
    { status: 201 },
  );
});
