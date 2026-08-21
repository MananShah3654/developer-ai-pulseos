# Milestone 9 — Meeting Intelligence

Read `/docs/AGENT_PROTOCOL.md` first (process/rules — applies always).
Then read only these sections of `/docs/architecture.md` before starting:

- §31 Meeting Processing
- §13 Commitments
- §12 Requirements & Evidence
- §16 Event Architecture (meeting.* events)
- §56 AI Context Strategy
- §57 Prompt Management

## Goal

Uploading a meeting recording produces timestamped, evidence-linked requirements/tasks/bugs/decisions/commitments that a manager can review — the platform's core differentiating flow.

## Scope — build this

- MP4/MOV/MP3/WAV upload to Cloud Storage, async pipeline via Pub/Sub (`meeting.uploaded` → transcription worker → `meeting.transcribed` → Meeting Intelligence → proposals).
- Transcription provider abstracted (don't hardcode one vendor).
- Timestamped segments stored per §14's `meetingSegments` collection — don't duplicate full transcripts across documents.
- Extraction of requirements, tasks, bugs, decisions, commitments, deadlines, blockers, people, each with timestamp-range evidence per §12.
- `Commitment` entity per §13 (person, text, dueAt, status, source evidence, linkedWorkItemIds) — separate from WorkItem, since not every commitment becomes a task immediately.
- Route extracted proposals through the same duplicate-detection + approval flow as Milestones 6/8.

## Explicitly out of scope for this milestone

- Commitment-vs-reality monitoring (comparing commitment status against Jira/GitHub state) — that's Milestone 10's risk engine, not extraction itself.
- Speaker identification can be best-effort/optional if the transcription provider doesn't support it well.

## Exit condition / acceptance criteria

This milestone's real acceptance test is the platform's core demo scenario from §4: upload a meeting → AI extracts a bug with assignee/reviewer/QA/deadline → manager approves → Jira issue created → developer sees it as #1 focus. Run this exact scenario against seed data end-to-end.

## Relevant files (expected to be touched)

- /workers/meeting-processing
- /packages/ai (meeting extraction prompts/schemas)
- /packages/domain (Commitment)

## Security considerations

Meeting recordings are Cloud Storage objects under tenant-namespaced paths. Transcript content must never leak across organizations in AI context (§56 — layered context retrieval, not org-wide dumps).

## Tests required

E2E test for the full core scenario (§58's E2E scenario). Unit tests for commitment-status transitions.
