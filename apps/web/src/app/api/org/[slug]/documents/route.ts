import { listDocuments, uploadDocumentForContext } from '@pulseos/application';
import { validationError } from '@pulseos/shared';
import { processDocument } from '@pulseos/worker-document-processing';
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

  const documents = await listDocuments(getServiceDeps(), ctx);

  return NextResponse.json({
    documents: documents.map((document) => ({
      id: document.id,
      fileName: document.fileName,
      mimeType: document.mimeType,
      status: document.status,
      uploadedAt: document.uploadedAt,
    })),
  });
});

/**
 * Upload → extraction → proposals, all in one request (§32). Runs
 * synchronously rather than handing off to a queue — there is no deployed
 * worker infrastructure yet (`process-document.ts`'s own doc comment), and
 * this environment's documents are small enough that the round trip is
 * fast. A slow real provider or a large PDF is the honest reason to split
 * this later, not a correctness concern today.
 */
export const POST = withErrorHandling(async (request: Request, { params }: RouteParams) => {
  const { slug } = await params;
  const { ctx } = await requireTenantContext(slug);
  await enforceRateLimit(ctx, 'AI_ACTION');

  const formData = await request.formData().catch(() => null);
  const file = formData?.get('file');
  const projectId = formData?.get('projectId');

  if (!(file instanceof Blob) || file.size === 0) {
    throw validationError('Request must include a non-empty file', {
      code: 'document.file_missing',
      userMessage: 'Choose a file to upload.',
    });
  }

  const fileName = file instanceof File ? file.name : 'upload';
  const data = Buffer.from(await file.arrayBuffer());

  const deps = getServiceDeps();

  const document = await uploadDocumentForContext(deps, ctx, {
    fileName,
    mimeType: file.type,
    data,
    projectId: typeof projectId === 'string' && projectId.length > 0 ? projectId : null,
  });

  const result = await processDocument(
    {
      work: deps,
      ai: deps.ai,
      documents: deps.documents,
      storage: deps.storage,
      provider: deps.provider,
      events: deps.events,
      ids: deps.ids,
    },
    ctx,
    document.id,
  );

  return NextResponse.json(
    {
      document: {
        id: result.document.id,
        status: result.document.status,
        errorMessage: result.document.errorMessage,
      },
      extraction:
        result.extraction === null
          ? null
          : { summary: result.extraction.summary, itemCount: result.extraction.items.length },
      approvalCount: result.approvals.length,
    },
    { status: 201 },
  );
});
