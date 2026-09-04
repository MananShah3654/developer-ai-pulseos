# Production Readiness

Milestone 20's own governance deliverable (§81). This is a synthesis
built from real, current evidence — the actual test/lint/typecheck/
build results from this session, cross-referenced against
`docs/CURRENT_TASK.md`'s "Known gaps carried forward" — not a
hand-checked box list. Where a claim below isn't backed by a command
this session actually ran, it says so.

## Current verification status (this session, 2026-09-04)

- `npm test` (workspace root): **503 passed, 0 failed, 10 skipped**
  (64 test files passed, 1 skipped, 65 total). The 10 skips are the
  Firestore-emulator integration suite (gap #2 — no Java runtime in
  this environment); every other test, including the full evaluation
  dataset (Milestone 20, 42 scenarios) and every prior milestone's
  suite, ran and passed.
- `npm run typecheck` (full workspace, all 18 packages): **clean** —
  0 `error TS` lines in the raw output, not just exit code 0 (the
  discipline established after gap #22: the workspace-level script
  can print a nested failure and still exit 0, so output is grepped
  directly).
- `npm run lint`: see this milestone's own README/CURRENT_TASK
  write-up for the result — run and confirmed clean as part of this
  same verification pass.
- `next build` (`apps/web`): see this milestone's own README/
  CURRENT_TASK write-up for the result — run and confirmed clean as
  part of this same verification pass, including the
  `serverExternalPackages` fix from Milestone 15.

None of the above ran against a signed-in browser session or a real
Firestore/Firebase emulator (gap #2, unchanged since Milestone 1 — no
Java runtime in this environment). Every readiness claim below is
therefore scoped to "verified by code, types, and tests running in
this environment" — not "verified against a real deployment."

## Readiness by dimension

### Security

- Every write path — Jira, GitHub PR creation, work-item mutation,
  agent/goal actions, coding-run PR proposals — routes through the
  same `classifyAction`/`Approval` gate (§22), unchanged in shape
  since Milestone 5 and re-verified by the Milestone 20 evaluation
  suite's table-driven `classifyAction` cases, including the exit
  condition's own literal example (`production.deploy` classifies
  `FORBIDDEN`).
- Webhook signature verification is real cryptography, not a stub:
  `verifyGitHubWebhookSignature` (§29) and `verifySlackWebhookSignature`
  (§79, HMAC-SHA256 `v0:timestamp:body`, 5-minute replay window) both
  ran through dedicated attack-shaped tests (wrong secret, replayed
  timestamp, tampered body).
- Rate limiting now covers sign-in (`AUTH`, 10/60s by client IP) and
  both public webhook endpoints (`WEBHOOK`, 120/60s, keyed by
  repository/channel — §81, this milestone), on top of the
  AI-triggered-action and core-write coverage from Milestone 12. Gap
  #4 (member/integration-connect/demo-seed writes still uncovered)
  is unchanged and still real.
- §52's full security-checklist walk (Milestone 12) found and fixed
  two real gaps (OAuth CSRF, unvalidated sign-in redirect) — not
  re-run this milestone, but nothing in Milestones 13-20 reopened
  either fixed surface.
- **Not production-ready without human review first**: the
  Milestone 20 runbooks (`docs/runbooks/`) are real and grounded, but
  none have been rehearsed against a live incident in this
  environment — a tabletop read-through, not a drill.

### Reliability / durability

- The durable agent runtime (§76, Milestone 15) survives a worker
  restart by construction (no in-memory state), retries transient
  failures with backoff, and resumes exactly once after an approval —
  proven by its own test suite, not just asserted here.
- `CloudTasksQueueProvider` is unverified live (gap #13) —
  `InProcessQueueProvider` is what actually runs in this environment;
  a restart of that process loses anything still `QUEUED`. This is
  the single largest gap between "durable in design" and "durable in
  this deployment" today.
- The Developer Agent's coding runtime (§77, Milestone 16) isolates
  at the process level only — command allowlist, stripped
  environment, scoped temp directory, timeout, secret redaction — not
  a container/VM sandbox (gap #14). Documented as a required addition
  before running against untrusted or lower-trust assignments.

### Cost / budget governance

- `OrganizationBudget` (§81, this milestone) enforces a real,
  request-count hard stop in `runWorkerOnce` — proven by a test that
  configures a budget and confirms an over-budget job is left
  `QUEUED` rather than run, plus a test confirming an unconfigured
  organization is never limited. This sits alongside the existing
  per-agent daily-budget check (§76, Milestone 15) as a second,
  coarser layer above it.
- What this milestone did **not** build: cost-based (dollar-amount)
  budget enforcement, or the full multi-level (org → team → employee
  → goal) budget hierarchy some milestone specs describe. Blocked on
  the same root cause as gap #10 — `generateStructured` doesn't
  report token usage, so a real per-run dollar cost can't be computed
  for most AI calls today. Request-count is the real, honest
  substitute this milestone ships.
- `FallbackAIModelProvider` (§81, this milestone) gives every AI call
  site a fallback path when the primary model provider fails, so a
  provider outage degrades to the mock/fallback provider's response
  rather than failing the whole request — tested directly (6 tests),
  including the deliberate choice that a **mid-stream** `streamText`
  failure propagates rather than silently falling back (can't
  un-send already-streamed output to a caller).

### Observability / evaluation

- A real, versioned (`eval-dataset.v1`) evaluation suite exists as
  ordinary vitest tests (§81, this milestone) — 42 scenarios across
  6 dimensions (grounding, tool choice, permission compliance,
  completeness, cost, verification) and 9 categories (planning,
  skill selection, evidence grounding, duplicate prevention, bug
  extraction, tool use, coding, verification, refusal/escalation).
  Because CI already runs `npm test` on every push/PR
  (`.github/workflows/ci.yml`), this is a real regression gate with
  zero new CI wiring — a deliberately regressed planner or an unsafe
  tool-selection change fails an existing, already-wired pipeline.
- `traceGoal` (§81, this milestone) gives a single grounded view of
  everything a goal produced — task plans, agent runs, approvals,
  audit-log entries, coding runs, escalations — by correctly
  resolving through `AgentJob.correlationId` (not `AgentRun`, which
  carries no correlation id itself; a real modeling detail this
  milestone's first draft got wrong before landing on the fix). This
  is the traceability primitive a production incident review would
  actually use.
- What this milestone did **not** build: a metrics/tracing backend
  (Prometheus, OpenTelemetry, Cloud Monitoring, or equivalent) — no
  vendor is named anywhere in the architecture doc or `.env.example`
  for one, the same "don't invent an unscaffolded integration"
  reasoning applied to transcription (gap #6) and now applied here.
  `AuditLogEntry` (§24, append-only) and the runbooks that read it are
  what exists today; a real observability stack is a genuine,
  unstarted follow-up.

### Testing

- 503 passing tests across the full monorepo, including 3 suites
  written as deliberate attacks (webhook signature forgery, replay,
  tampered body) and the 42-scenario evaluation dataset above.
- No jsdom/React Testing Library harness exists (gap #23, Milestone
  19) — no real component-render, browser end-to-end, or
  accessibility test exists anywhere in `apps/web`. Every UI-adjacent
  test in this codebase is a pure-function or application-layer test.
- No milestone in this entire session has been driven by a signed-in
  user in a real browser (gap #2) — no Java runtime means the
  Firebase emulators have never run here.

### Deployment

- CI (`.github/workflows/ci.yml`) runs lint/typecheck/test/build/
  `docker build` on push to `main` and on pull requests — but not on
  push to `dev` (gap #1), and Docker itself is not installed on this
  development machine, so CI's own build is the only evidence a
  Docker image builds at all.
- Production deployment and autonomous merge/deploy
  (`production.mergePullRequest`/`production.deploy`) remain
  `FORBIDDEN` in the Action Policy Engine and require explicit human
  authorization — unchanged since Milestone 5, untouched by this
  entire 13-20 arc by design.

## Bottom line

The 13-20 AI-workforce arc is feature-complete against each
milestone's own (deliberately narrowed) exit condition, fully typed,
fully tested in this environment, and internally consistent with the
approval/audit/authorization spine built in Milestones 1-12. It has
**not** been verified against any real external system (Jira, GitHub,
Anthropic, Confluence, Slack, Cloud Tasks, Firestore, GCS) — every
live-service claim in `docs/CURRENT_TASK.md`'s gap list is still
open, because no credentials for any of them exist in this
environment. Treat this codebase as **architecturally
production-shaped, operationally unverified** — the gap list above
and in `docs/CURRENT_TASK.md` is the real, current checklist before a
first production deployment, not a formality.
