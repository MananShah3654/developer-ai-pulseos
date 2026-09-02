import { listMeetings, uploadMeetingForContext } from '@pulseos/application';
import { validationError } from '@pulseos/shared';
import { processMeeting } from '@pulseos/worker-meeting-processing';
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

  const meetings = await listMeetings(getServiceDeps(), ctx);

  return NextResponse.json({
    meetings: meetings.map((meeting) => ({
      id: meeting.id,
      fileName: meeting.fileName,
      status: meeting.status,
      uploadedAt: meeting.uploadedAt,
    })),
  });
});

/** Upload → transcription → extraction → proposals, all in one request — same reasoning as the document upload route. */
export const POST = withErrorHandling(async (request: Request, { params }: RouteParams) => {
  const { slug } = await params;
  const { ctx } = await requireTenantContext(slug);
  await enforceRateLimit(ctx, 'AI_ACTION');

  const formData = await request.formData().catch(() => null);
  const file = formData?.get('file');
  const projectId = formData?.get('projectId');

  if (!(file instanceof Blob) || file.size === 0) {
    throw validationError('Request must include a non-empty file', {
      code: 'meeting.file_missing',
      userMessage: 'Choose a recording to upload.',
    });
  }

  const fileName = file instanceof File ? file.name : 'upload';
  const data = Buffer.from(await file.arrayBuffer());

  const deps = getServiceDeps();

  const meeting = await uploadMeetingForContext(deps, ctx, {
    fileName,
    mimeType: file.type,
    data,
    projectId: typeof projectId === 'string' && projectId.length > 0 ? projectId : null,
  });

  const result = await processMeeting(
    {
      work: deps,
      ai: deps.ai,
      meetings: deps.meetings,
      storage: deps.storage,
      provider: deps.provider,
      transcription: deps.transcription,
      events: deps.events,
      ids: deps.ids,
    },
    ctx,
    meeting.id,
  );

  return NextResponse.json(
    {
      meeting: {
        id: result.meeting.id,
        status: result.meeting.status,
        errorMessage: result.meeting.errorMessage,
      },
      approvalCount: result.approvals.length,
      commitmentCount: result.commitments.length,
    },
    { status: 201 },
  );
});
