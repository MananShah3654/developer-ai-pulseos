# Milestone 8 — Document Upload

Read `/docs/AGENT_PROTOCOL.md` first (process/rules — applies always).
Then read only these sections of `/docs/architecture.md` before starting:

- §32 Document Processing
- §15 Cloud Storage
- §12 Requirements & Evidence
- §27 Duplicate Detection (reused)
- §56 AI Context Strategy

## Goal

A user uploads a PDF (and later DOCX/TXT/images) and gets back structured, evidence-linked proposals — never task creation without review.

## Scope — build this

- Upload flow to Cloud Storage with MIME/size validation server-side (never trust client-side checks alone), tenant-namespaced storage paths.
- PDF processing first (per §32's MVP priority); extract summary, requirements, actions, decisions, risks, bugs, suggested project, with page-number evidence references (§12's `EvidenceReference`).
- Route extracted items through the same duplicate-detection flow from Milestone 6 before proposing new work.
- Store source file in Cloud Storage, extraction metadata in Firestore only — never store large extracted text/transcripts duplicated across documents.

## Explicitly out of scope for this milestone

- Video/audio meeting processing (Milestone 9) — documents only.
- DOCX support can be deferred if impractical; TXT/PDF/images are the required minimum.

## Exit condition / acceptance criteria

Uploading a sample PDF containing an obvious requirement produces a correctly evidence-linked proposal (with page reference) that a manager can review and approve into a real WorkItem, going through the same approval/audit path as Milestone 6.

## Relevant files (expected to be touched)

- /workers/document-processing
- /packages/ai (document extraction tool + schema)
- /apps/web (upload UI)

## Security considerations

Upload validation (MIME, size, extension) enforced server-side. Storage paths tenant-namespaced (`organizations/{orgId}/documents/...`). Signed URLs or authenticated backend access only — no public bucket access.

## Tests required

Unit test for extraction schema validation (reject malformed AI output). Integration test for the full upload → extraction → proposal → evidence-link chain against a fixture PDF.
