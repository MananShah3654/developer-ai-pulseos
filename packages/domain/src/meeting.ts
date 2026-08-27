import { assertNonEmptyString } from './validation';

/**
 * `Meeting`, `MeetingSegment`, and `Commitment` (§10, §13, §14, §31).
 *
 * `MeetingSegment` is a §10/§14 entity in its own right, but — same
 * reasoning as `AgentStep`/`AgentAction` in `agent-run.ts` — it is an
 * append-only child of exactly one `Meeting`, queried only through it, so it
 * is an embedded array rather than a separate top-level collection. This is
 * what "don't duplicate full transcripts across documents" (§14) actually
 * means in practice: the segments live once, on the meeting, never copied
 * into every extracted item that cites one.
 *
 * `Commitment` stays a real, independently-queried top-level entity per
 * §13 — Milestone 10's commitment monitoring needs to query commitments
 * directly, across meetings, which an embedded shape couldn't support.
 */

export const MEETING_MIME_TYPES = [
  'video/mp4',
  'video/quicktime',
  'audio/mpeg',
  'audio/wav',
] as const;
export type MeetingMimeType = (typeof MEETING_MIME_TYPES)[number];

export function isMeetingMimeType(value: string): value is MeetingMimeType {
  return (MEETING_MIME_TYPES as readonly string[]).includes(value);
}

export const MEETING_STATUSES = ['UPLOADED', 'TRANSCRIBING', 'ANALYZED', 'FAILED'] as const;
export type MeetingStatus = (typeof MEETING_STATUSES)[number];

export interface MeetingSegment {
  readonly startSeconds: number;
  readonly endSeconds: number;
  readonly speakerLabel: string | null;
  readonly text: string;
}

export interface Meeting {
  readonly id: string;
  readonly organizationId: string;
  readonly projectId: string | null;
  readonly fileName: string;
  readonly mimeType: MeetingMimeType;
  readonly sizeBytes: number;
  readonly storageRef: string;
  readonly status: MeetingStatus;
  readonly errorMessage: string | null;
  readonly segments: readonly MeetingSegment[];
  readonly uploadedByUserId: string;
  readonly uploadedAt: Date;
  readonly updatedAt: Date;
}

export interface UploadMeetingInput {
  id: string;
  organizationId: string;
  projectId?: string | null;
  fileName: string;
  mimeType: MeetingMimeType;
  sizeBytes: number;
  storageRef: string;
  uploadedByUserId: string;
  now: Date;
}

export function uploadMeeting({
  id,
  organizationId,
  projectId = null,
  fileName,
  mimeType,
  sizeBytes,
  storageRef,
  uploadedByUserId,
  now,
}: UploadMeetingInput): Meeting {
  return {
    id,
    organizationId,
    projectId,
    fileName: assertNonEmptyString(fileName, 'File name', { min: 1, max: 255 }),
    mimeType,
    sizeBytes,
    storageRef,
    status: 'UPLOADED',
    errorMessage: null,
    segments: [],
    uploadedByUserId,
    uploadedAt: now,
    updatedAt: now,
  };
}

export function markMeetingTranscribing(meeting: Meeting, now: Date): Meeting {
  return { ...meeting, status: 'TRANSCRIBING', updatedAt: now };
}

export function attachMeetingSegments(
  meeting: Meeting,
  segments: readonly MeetingSegment[],
  now: Date,
): Meeting {
  return { ...meeting, segments, updatedAt: now };
}

export function markMeetingAnalyzed(meeting: Meeting, now: Date): Meeting {
  return { ...meeting, status: 'ANALYZED', errorMessage: null, updatedAt: now };
}

export function markMeetingFailed(meeting: Meeting, errorMessage: string, now: Date): Meeting {
  return { ...meeting, status: 'FAILED', errorMessage, updatedAt: now };
}

export const COMMITMENT_STATUSES = [
  'OPEN',
  'FULFILLED',
  'AT_RISK',
  'OVERDUE',
  'CANCELLED',
] as const;
export type CommitmentStatus = (typeof COMMITMENT_STATUSES)[number];

export interface CommitmentSource {
  readonly meetingId: string;
  readonly timestampStartSeconds: number | null;
  readonly timestampEndSeconds: number | null;
}

export interface Commitment {
  readonly id: string;
  readonly organizationId: string;
  readonly projectId: string | null;
  /** Free text — matching to a real `User` is a later, human step, never assumed from a name mentioned in a transcript. */
  readonly personName: string | null;
  readonly text: string;
  readonly dueAt: Date | null;
  readonly status: CommitmentStatus;
  readonly source: CommitmentSource;
  readonly linkedWorkItemIds: readonly string[];
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface CreateCommitmentInput {
  id: string;
  organizationId: string;
  projectId?: string | null;
  personName?: string | null;
  text: string;
  dueAt?: Date | null;
  source: CommitmentSource;
  now: Date;
}

export function createCommitment({
  id,
  organizationId,
  projectId = null,
  personName = null,
  text,
  dueAt = null,
  source,
  now,
}: CreateCommitmentInput): Commitment {
  return {
    id,
    organizationId,
    projectId,
    personName,
    text: assertNonEmptyString(text, 'Commitment text', { min: 3, max: 500 }),
    dueAt,
    status: 'OPEN',
    source,
    linkedWorkItemIds: [],
    createdAt: now,
    updatedAt: now,
  };
}

function isOpenLike(status: CommitmentStatus): boolean {
  return status === 'OPEN' || status === 'AT_RISK' || status === 'OVERDUE';
}

export function fulfillCommitment(commitment: Commitment, now: Date): Commitment {
  if (!isOpenLike(commitment.status)) return commitment;

  return { ...commitment, status: 'FULFILLED', updatedAt: now };
}

export function cancelCommitment(commitment: Commitment, now: Date): Commitment {
  if (!isOpenLike(commitment.status)) return commitment;

  return { ...commitment, status: 'CANCELLED', updatedAt: now };
}

/** Due soon with no linked progress — Milestone 10 sets this before a commitment actually lapses. */
export function markCommitmentAtRisk(commitment: Commitment, now: Date): Commitment {
  if (commitment.status !== 'OPEN') return commitment;

  return { ...commitment, status: 'AT_RISK', updatedAt: now };
}

export function markCommitmentOverdue(commitment: Commitment, now: Date): Commitment {
  if (commitment.status !== 'OPEN' && commitment.status !== 'AT_RISK') return commitment;

  return { ...commitment, status: 'OVERDUE', updatedAt: now };
}

export function linkCommitmentToWorkItem(
  commitment: Commitment,
  workItemId: string,
  now: Date,
): Commitment {
  if (commitment.linkedWorkItemIds.includes(workItemId)) return commitment;

  return {
    ...commitment,
    linkedWorkItemIds: [...commitment.linkedWorkItemIds, workItemId],
    updatedAt: now,
  };
}
