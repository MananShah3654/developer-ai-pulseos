import { decideApproval } from '@pulseos/ai';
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
  params: Promise<{ slug: string; approvalId: string }>;
}

/** Approving executes the write immediately (§23) — idempotent even if this is retried. */
export const POST = withErrorHandling(async (request: Request, { params }: RouteParams) => {
  const { slug, approvalId } = await params;
  const { ctx } = await requireTenantContext(slug);
  await enforceRateLimit(ctx, 'AI_ACTION');

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const decision = body?.['decision'];

  if (decision !== 'APPROVE' && decision !== 'REJECT') {
    throw validationError('Request body must contain decision: "APPROVE" | "REJECT"', {
      code: 'approval.decision_invalid',
      userMessage: 'Choose approve or reject.',
    });
  }

  const deps = getServiceDeps();
  const jira = await getJiraServiceForOrg(ctx);

  const approval = await decideApproval({ ...deps, jira }, ctx, approvalId, decision);

  return NextResponse.json({
    id: approval.id,
    status: approval.status,
    executedAt: approval.executedAt,
    executionResult: approval.executionResult,
  });
});
