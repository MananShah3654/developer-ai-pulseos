import type { WorkServiceDeps } from '@pulseos/application';
import {
  type AgentRun,
  type Approval,
  attachMeetingSegments,
  type Commitment,
  markMeetingAnalyzed,
  markMeetingFailed,
  markMeetingTranscribing,
  type Meeting,
  type TenantContext,
} from '@pulseos/domain';
import {
  MEETING_EXTRACTION_SYSTEM_PROMPT,
  type MeetingExtractionResult,
  MeetingExtractionResultSchema,
  proposeWorkFromMeetingExtraction,
  type AIModelProvider,
  type TranscriptionProvider,
  type TranscriptSegment,
} from '@pulseos/ai';
import type { AiRepositories, MeetingRepositories } from '@pulseos/database';
import { createDomainEvent, type EventPublisher } from '@pulseos/events';
import { AppError, notFoundError } from '@pulseos/shared';
import type { ObjectStorage } from '@pulseos/storage';

import { buildDeterministicMeetingExtraction } from './deterministic-extraction';

/**
 * The meeting processing pipeline (§31): Upload → Cloud Storage →
 * `meeting.uploaded` (already published by `uploadMeetingForContext`) →
 * transcription → `meeting.transcribed` → extraction → `meeting.analyzed` →
 * duplicate-checked proposals plus directly-recorded commitments. Runs
 * in-process rather than as separate Pub/Sub-triggered Cloud Run services —
 * same reasoning as `workers/document-processing`'s pipeline.
 */

export interface ProcessMeetingDeps {
  readonly work: WorkServiceDeps;
  readonly ai: AiRepositories;
  readonly meetings: MeetingRepositories;
  readonly storage: ObjectStorage;
  readonly provider: AIModelProvider;
  readonly transcription: TranscriptionProvider;
  readonly events: EventPublisher;
  readonly ids: { next(prefix: string): string };
}

export interface ProcessMeetingResult {
  readonly meeting: Meeting;
  readonly agentRun: AgentRun | null;
  readonly approvals: readonly Approval[];
  readonly commitments: readonly Commitment[];
}

function buildPrompt(
  meeting: Meeting,
  segments: readonly TranscriptSegment[],
  draft: MeetingExtractionResult,
): string {
  return [
    `Meeting recording: ${meeting.fileName}`,
    '',
    'Transcript:',
    segments
      .map(
        (segment) =>
          `[${segment.startSeconds}s-${segment.endSeconds}s] ${segment.speakerLabel ?? 'Unknown'}: ${segment.text}`,
      )
      .join('\n'),
    '',
    "Deterministic draft extraction (a starting point — refine it using the transcript above, but don't invent content, due dates, or timestamps it doesn't support):",
    JSON.stringify(draft),
  ].join('\n');
}

export async function processMeeting(
  deps: ProcessMeetingDeps,
  ctx: TenantContext,
  meetingId: string,
): Promise<ProcessMeetingResult> {
  const uploaded = await deps.meetings.meetings.findById(ctx, meetingId);
  if (uploaded === null) {
    throw notFoundError(`No meeting ${meetingId}`, { code: 'meeting.not_found' });
  }

  let meeting = await deps.meetings.meetings.update(
    ctx,
    markMeetingTranscribing(uploaded, new Date()),
  );

  try {
    const fileBytes = await deps.storage.download(meeting.storageRef);
    const transcription = await deps.transcription.transcribe(fileBytes, meeting.mimeType);

    meeting = await deps.meetings.meetings.update(
      ctx,
      attachMeetingSegments(meeting, transcription.segments, new Date()),
    );

    await deps.events.publish(
      createDomainEvent({
        id: deps.ids.next('evt'),
        type: 'meeting.transcribed',
        organizationId: ctx.organizationId,
        entityId: meeting.id,
        correlationId: deps.ids.next('corr'),
        payload: { meetingId: meeting.id, segmentCount: transcription.segments.length },
        now: new Date(),
      }),
    );

    const draft = buildDeterministicMeetingExtraction(transcription.segments);

    const extractionResult = await deps.provider.generateStructured({
      system: MEETING_EXTRACTION_SYSTEM_PROMPT,
      prompt: buildPrompt(meeting, transcription.segments, draft),
      schema: MeetingExtractionResultSchema,
      schemaName: 'MeetingExtractionResult',
    });

    meeting = await deps.meetings.meetings.update(ctx, markMeetingAnalyzed(meeting, new Date()));

    await deps.events.publish(
      createDomainEvent({
        id: deps.ids.next('evt'),
        type: 'meeting.analyzed',
        organizationId: ctx.organizationId,
        entityId: meeting.id,
        correlationId: deps.ids.next('corr'),
        payload: {
          meetingId: meeting.id,
          itemCount: extractionResult.items.length,
          commitmentCount: extractionResult.commitments.length,
        },
        now: new Date(),
      }),
    );

    let agentRun: AgentRun | null = null;
    let approvals: readonly Approval[] = [];
    let commitments: readonly Commitment[] = [];

    if (meeting.projectId !== null) {
      const proposal = await proposeWorkFromMeetingExtraction(
        { ...deps.work, ai: deps.ai, meetings: deps.meetings },
        ctx,
        { meetingId: meeting.id, projectId: meeting.projectId, extraction: extractionResult },
      );

      agentRun = proposal.agentRun;
      approvals = proposal.approvals;
      commitments = proposal.commitments;
    }

    return { meeting, agentRun, approvals, commitments };
  } catch (error) {
    const failed = await deps.meetings.meetings.update(
      ctx,
      markMeetingFailed(meeting, AppError.from(error).message, new Date()),
    );

    return { meeting: failed, agentRun: null, approvals: [], commitments: [] };
  }
}
