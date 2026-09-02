import { getWorkItem, uploadDocumentForContext } from '@pulseos/application';
import { proposeBugFromQaReport } from '@pulseos/ai';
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
  params: Promise<{ slug: string; workItemId: string }>;
}

/**
 * Tester reports a failure → structured bug proposal → pending `Approval`
 * (§35, Milestone 11). Multipart, not JSON, because the screenshot is
 * optional but shares the request — same shape as the document upload route.
 *
 * The screenshot (when present) is uploaded as a `Document` first, through
 * the same MIME/size validation as Milestone 8, and only its id is carried
 * on the bug proposal; the actual evidence stays in object storage.
 */
export const POST = withErrorHandling(async (request: Request, { params }: RouteParams) => {
  const { slug, workItemId } = await params;
  const { ctx } = await requireTenantContext(slug);
  await enforceRateLimit(ctx, 'AI_ACTION');
  const deps = getServiceDeps();

  const formData = await request.formData().catch(() => null);
  const failureDescription = formData?.get('failureDescription');
  const requirementId = formData?.get('requirementId');
  const screenshot = formData?.get('screenshot');

  if (typeof failureDescription !== 'string' || failureDescription.trim().length === 0) {
    throw validationError('Request must include a non-empty failureDescription', {
      code: 'qa.failure_description_missing',
      userMessage: 'Describe what went wrong.',
    });
  }

  const workItem = await getWorkItem(deps, ctx, workItemId);

  let screenshotDocumentId: string | null = null;
  if (screenshot instanceof Blob && screenshot.size > 0) {
    const document = await uploadDocumentForContext(deps, ctx, {
      fileName: screenshot instanceof File ? screenshot.name : 'screenshot',
      mimeType: screenshot.type,
      data: Buffer.from(await screenshot.arrayBuffer()),
      projectId: workItem.projectId,
    });
    screenshotDocumentId = document.id;
  }

  const jira = await getJiraServiceForOrg(ctx);

  const result = await proposeBugFromQaReport({ ...deps, jira }, ctx, {
    workItemId,
    projectId: workItem.projectId,
    failureDescription,
    requirementId: typeof requirementId === 'string' && requirementId.length > 0 ? requirementId : null,
    screenshotDocumentId,
  });

  return NextResponse.json(
    {
      agentRunId: result.agentRun.id,
      approval: { id: result.approval.id, status: result.approval.status },
      proposal: result.proposal,
      duplicates: result.duplicates,
    },
    { status: 201 },
  );
});
