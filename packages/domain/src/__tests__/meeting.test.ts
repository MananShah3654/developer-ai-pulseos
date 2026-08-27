import { describe, expect, it } from 'vitest';

import {
  attachMeetingSegments,
  cancelCommitment,
  createCommitment,
  fulfillCommitment,
  linkCommitmentToWorkItem,
  markCommitmentAtRisk,
  markCommitmentOverdue,
  markMeetingAnalyzed,
  markMeetingFailed,
  markMeetingTranscribing,
  uploadMeeting,
} from '../meeting';

const NOW = new Date('2026-01-01T00:00:00.000Z');
const LATER = new Date('2026-01-02T00:00:00.000Z');

function newCommitment() {
  return createCommitment({
    id: 'commit_1',
    organizationId: 'org_a',
    personName: 'Manish',
    text: 'Manish will finish the refund API today.',
    dueAt: NOW,
    source: { meetingId: 'meeting_1', timestampStartSeconds: 120, timestampEndSeconds: 128 },
    now: NOW,
  });
}

describe('Commitment status transitions (§13)', () => {
  it('starts OPEN', () => {
    expect(newCommitment().status).toBe('OPEN');
  });

  it('fulfills an open commitment', () => {
    const fulfilled = fulfillCommitment(newCommitment(), LATER);

    expect(fulfilled.status).toBe('FULFILLED');
    expect(fulfilled.updatedAt).toEqual(LATER);
  });

  it('flags an open commitment AT_RISK, then OVERDUE', () => {
    const atRisk = markCommitmentAtRisk(newCommitment(), LATER);
    expect(atRisk.status).toBe('AT_RISK');

    const overdue = markCommitmentOverdue(atRisk, LATER);
    expect(overdue.status).toBe('OVERDUE');
  });

  it('allows OVERDUE directly from OPEN, skipping AT_RISK', () => {
    const overdue = markCommitmentOverdue(newCommitment(), LATER);
    expect(overdue.status).toBe('OVERDUE');
  });

  it('fulfills a commitment that was AT_RISK or OVERDUE — catching up still counts', () => {
    const atRisk = markCommitmentAtRisk(newCommitment(), LATER);
    expect(fulfillCommitment(atRisk, LATER).status).toBe('FULFILLED');

    const overdue = markCommitmentOverdue(newCommitment(), LATER);
    expect(fulfillCommitment(overdue, LATER).status).toBe('FULFILLED');
  });

  it('cancels an open commitment', () => {
    expect(cancelCommitment(newCommitment(), LATER).status).toBe('CANCELLED');
  });

  it('is a no-op to re-flag a commitment that already reached a terminal state', () => {
    const fulfilled = fulfillCommitment(newCommitment(), LATER);

    expect(markCommitmentAtRisk(fulfilled, LATER)).toEqual(fulfilled);
    expect(markCommitmentOverdue(fulfilled, LATER)).toEqual(fulfilled);
    expect(fulfillCommitment(fulfilled, LATER)).toEqual(fulfilled);
    expect(cancelCommitment(fulfilled, LATER)).toEqual(fulfilled);

    const cancelled = cancelCommitment(newCommitment(), LATER);
    expect(fulfillCommitment(cancelled, LATER)).toEqual(cancelled);
  });

  it('links a WorkItem exactly once, even if linked twice', () => {
    let commitment = newCommitment();
    commitment = linkCommitmentToWorkItem(commitment, 'work_1', LATER);
    commitment = linkCommitmentToWorkItem(commitment, 'work_1', LATER);

    expect(commitment.linkedWorkItemIds).toEqual(['work_1']);
  });
});

describe('Meeting lifecycle', () => {
  function newMeeting() {
    return uploadMeeting({
      id: 'meeting_1',
      organizationId: 'org_a',
      fileName: 'standup.mp4',
      mimeType: 'video/mp4',
      sizeBytes: 1024,
      storageRef: 'organizations/org_a/meetings/meeting_1/standup.mp4',
      uploadedByUserId: 'user_a',
      now: NOW,
    });
  }

  it('starts UPLOADED with no segments', () => {
    const meeting = newMeeting();

    expect(meeting.status).toBe('UPLOADED');
    expect(meeting.segments).toEqual([]);
  });

  it('moves through transcribing, segments attached, then analyzed', () => {
    let meeting = markMeetingTranscribing(newMeeting(), LATER);
    expect(meeting.status).toBe('TRANSCRIBING');

    meeting = attachMeetingSegments(
      meeting,
      [{ startSeconds: 0, endSeconds: 5, speakerLabel: 'Manish', text: 'Hello everyone.' }],
      LATER,
    );
    expect(meeting.segments).toHaveLength(1);

    meeting = markMeetingAnalyzed(meeting, LATER);
    expect(meeting.status).toBe('ANALYZED');
  });

  it('marks a meeting FAILED with the error preserved', () => {
    const failed = markMeetingFailed(newMeeting(), 'transcription provider unreachable', LATER);

    expect(failed.status).toBe('FAILED');
    expect(failed.errorMessage).toBe('transcription provider unreachable');
  });
});
