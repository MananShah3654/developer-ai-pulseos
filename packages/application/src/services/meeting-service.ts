import { authorize } from '@pulseos/auth';
import type { MeetingRepositories } from '@pulseos/database';
import {
  type Commitment,
  isMeetingMimeType,
  type Meeting,
  type TenantContext,
  uploadMeeting,
} from '@pulseos/domain';
import { createDomainEvent, type EventPublisher } from '@pulseos/events';
import { notFoundError, validationError } from '@pulseos/shared';
import { documentStorageRef, type ObjectStorage } from '@pulseos/storage';

import type { Clock, IdGenerator } from '../ports';

/**
 * Meeting upload (§15, §31, §52, §16). Same permission reasoning as
 * `document-service.ts` — `meeting.upload` is the one permission the
 * matrix already defines for "bring evidence into the system."
 *
 * Emits `meeting.uploaded` (§16) — named explicitly in this milestone's
 * scope, unlike Milestone 8's document upload, which doesn't emit one.
 */
export interface MeetingServiceDeps {
  readonly meetings: MeetingRepositories;
  readonly storage: ObjectStorage;
  readonly events: EventPublisher;
  readonly clock: Clock;
  readonly ids: IdGenerator;
}

/** §15: never rely on client-side validation alone. */
const MAX_UPLOAD_BYTES = 500 * 1024 * 1024;

export interface UploadMeetingInput {
  readonly fileName: string;
  readonly mimeType: string;
  readonly data: Buffer;
  readonly projectId?: string | null;
}

export async function uploadMeetingForContext(
  deps: MeetingServiceDeps,
  ctx: TenantContext,
  input: UploadMeetingInput,
): Promise<Meeting> {
  authorize(ctx, 'meeting.upload');

  if (!isMeetingMimeType(input.mimeType)) {
    throw validationError(`Unsupported file type: ${input.mimeType}`, {
      code: 'meeting.mime_type_invalid',
      userMessage: 'Upload an MP4, MOV, MP3, or WAV file.',
    });
  }

  if (input.data.byteLength === 0 || input.data.byteLength > MAX_UPLOAD_BYTES) {
    throw validationError(`Invalid file size: ${input.data.byteLength} bytes`, {
      code: 'meeting.size_invalid',
      userMessage: `Files must be under ${Math.floor(MAX_UPLOAD_BYTES / (1024 * 1024))}MB.`,
    });
  }

  const now = deps.clock.now();
  const id = deps.ids.next('meet');
  const storageRef = documentStorageRef(ctx.organizationId, id, input.fileName).replace(
    '/documents/',
    '/meetings/',
  );

  await deps.storage.upload(storageRef, input.data, input.mimeType);

  const meeting = await deps.meetings.meetings.create(
    ctx,
    uploadMeeting({
      id,
      organizationId: ctx.organizationId,
      projectId: input.projectId ?? null,
      fileName: input.fileName,
      mimeType: input.mimeType,
      sizeBytes: input.data.byteLength,
      storageRef,
      uploadedByUserId: ctx.userId,
      now,
    }),
  );

  await deps.events.publish(
    createDomainEvent({
      id: deps.ids.next('evt'),
      type: 'meeting.uploaded',
      organizationId: ctx.organizationId,
      actorId: ctx.userId,
      entityId: meeting.id,
      correlationId: deps.ids.next('corr'),
      payload: { meetingId: meeting.id, fileName: meeting.fileName },
      now,
    }),
  );

  return meeting;
}

export async function listMeetings(
  deps: MeetingServiceDeps,
  ctx: TenantContext,
): Promise<readonly Meeting[]> {
  authorize(ctx, 'meeting.read');

  return deps.meetings.meetings.listByOrganization(ctx);
}

export async function getMeeting(
  deps: MeetingServiceDeps,
  ctx: TenantContext,
  meetingId: string,
): Promise<Meeting> {
  authorize(ctx, 'meeting.read');

  const meeting = await deps.meetings.meetings.findById(ctx, meetingId);

  if (meeting === null) {
    throw notFoundError(`No meeting ${meetingId}`, { code: 'meeting.not_found' });
  }

  return meeting;
}

export async function listCommitments(
  deps: MeetingServiceDeps,
  ctx: TenantContext,
): Promise<readonly Commitment[]> {
  authorize(ctx, 'meeting.read');

  return deps.meetings.commitments.listByOrganization(ctx);
}
