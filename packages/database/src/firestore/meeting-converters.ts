import type {
  Commitment,
  CommitmentSource,
  CommitmentStatus,
  Meeting,
  MeetingMimeType,
  MeetingSegment,
  MeetingStatus,
} from '@pulseos/domain';
import { Timestamp } from 'firebase-admin/firestore';

/** Domain <-> Firestore mapping for meetings and commitments (§13, §31, §14). */

type Doc = Record<string, unknown>;

function toDate(value: unknown, field: string): Date {
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;

  throw new Error(`Expected a timestamp for ${field}, received ${typeof value}`);
}

function toOptionalDate(value: unknown, field: string): Date | null {
  return value === null || value === undefined ? null : toDate(value, field);
}

function toOptionalTimestamp(value: Date | null): Timestamp | null {
  return value === null ? null : Timestamp.fromDate(value);
}

function requireString(value: unknown, field: string): string {
  if (typeof value !== 'string') {
    throw new Error(`Expected a string for ${field}, received ${typeof value}`);
  }
  return value;
}

function optionalString(value: unknown): string | null {
  return value === null || value === undefined ? null : String(value);
}

function requireNumber(value: unknown, field: string): number {
  if (typeof value !== 'number') {
    throw new Error(`Expected a number for ${field}, received ${typeof value}`);
  }
  return value;
}

function optionalNumber(value: unknown): number | null {
  return value === null || value === undefined ? null : Number(value);
}

export const meetingConverter = {
  toDoc(meeting: Meeting): Doc {
    return {
      organizationId: meeting.organizationId,
      projectId: meeting.projectId,
      fileName: meeting.fileName,
      mimeType: meeting.mimeType,
      sizeBytes: meeting.sizeBytes,
      storageRef: meeting.storageRef,
      status: meeting.status,
      errorMessage: meeting.errorMessage,
      segments: meeting.segments.map((segment) => ({ ...segment })),
      uploadedByUserId: meeting.uploadedByUserId,
      uploadedAt: Timestamp.fromDate(meeting.uploadedAt),
      updatedAt: Timestamp.fromDate(meeting.updatedAt),
    };
  },

  fromDoc(id: string, doc: Doc): Meeting {
    const segments = Array.isArray(doc['segments']) ? (doc['segments'] as MeetingSegment[]) : [];

    return {
      id,
      organizationId: requireString(doc['organizationId'], 'meeting.organizationId'),
      projectId: optionalString(doc['projectId']),
      fileName: requireString(doc['fileName'], 'meeting.fileName'),
      mimeType: requireString(doc['mimeType'], 'meeting.mimeType') as MeetingMimeType,
      sizeBytes: requireNumber(doc['sizeBytes'], 'meeting.sizeBytes'),
      storageRef: requireString(doc['storageRef'], 'meeting.storageRef'),
      status: requireString(doc['status'], 'meeting.status') as MeetingStatus,
      errorMessage: optionalString(doc['errorMessage']),
      segments: segments.map((segment) => ({
        startSeconds: segment.startSeconds,
        endSeconds: segment.endSeconds,
        speakerLabel: segment.speakerLabel ?? null,
        text: segment.text,
      })),
      uploadedByUserId: requireString(doc['uploadedByUserId'], 'meeting.uploadedByUserId'),
      uploadedAt: toDate(doc['uploadedAt'], 'meeting.uploadedAt'),
      updatedAt: toDate(doc['updatedAt'], 'meeting.updatedAt'),
    };
  },
};

export const commitmentConverter = {
  toDoc(commitment: Commitment): Doc {
    return {
      organizationId: commitment.organizationId,
      projectId: commitment.projectId,
      personName: commitment.personName,
      text: commitment.text,
      dueAt: toOptionalTimestamp(commitment.dueAt),
      status: commitment.status,
      source: { ...commitment.source },
      linkedWorkItemIds: [...commitment.linkedWorkItemIds],
      createdAt: Timestamp.fromDate(commitment.createdAt),
      updatedAt: Timestamp.fromDate(commitment.updatedAt),
    };
  },

  fromDoc(id: string, doc: Doc): Commitment {
    const source = (doc['source'] ?? {}) as Record<string, unknown>;
    const linkedWorkItemIds = Array.isArray(doc['linkedWorkItemIds'])
      ? doc['linkedWorkItemIds']
      : [];

    return {
      id,
      organizationId: requireString(doc['organizationId'], 'commitment.organizationId'),
      projectId: optionalString(doc['projectId']),
      personName: optionalString(doc['personName']),
      text: requireString(doc['text'], 'commitment.text'),
      dueAt: toOptionalDate(doc['dueAt'], 'commitment.dueAt'),
      status: requireString(doc['status'], 'commitment.status') as CommitmentStatus,
      source: {
        meetingId: requireString(source['meetingId'], 'commitment.source.meetingId'),
        timestampStartSeconds: optionalNumber(source['timestampStartSeconds']),
        timestampEndSeconds: optionalNumber(source['timestampEndSeconds']),
      } satisfies CommitmentSource,
      linkedWorkItemIds: linkedWorkItemIds.map((value) => String(value)),
      createdAt: toDate(doc['createdAt'], 'commitment.createdAt'),
      updatedAt: toDate(doc['updatedAt'], 'commitment.updatedAt'),
    };
  },
};
