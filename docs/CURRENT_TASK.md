# Current Task

## Module

Milestone 12 — Production Hardening

## Goal

Not yet started. See `docs/milestones/milestone-12-production-hardening.md`.

## Already Done

**Milestone 0 — Foundation** (complete): npm workspace monorepo, §48 package
boundaries, Next.js app, `/api/health`, Docker image, CI pipeline.

**Milestone 1 — Identity & Tenancy** (complete): error categories, domain
entities, permission engine with `authorize()`, repository ports with
in-memory and Firestore implementations, Firebase emulator setup, deny-all
`firestore.rules`, session cookies, tenant context resolution, organization
and invitation flows, sign-in / organization / invitation pages, `SecretStore`,
and the route-level cross-tenant isolation suite.

**Milestone 2 — Core Work System** (complete): Project, ProjectMember,
WorkItem, Requirement and Release entities with server-enforced status
transitions; work-system repositories; project and work-item services and API
routes; role-aware navigation and dashboards; labeled demo data; and the
work-system isolation suite.

**Milestone 3 — Admin / Owner Command Center** (complete): deterministic risk
engine, Attention Inbox, and Team Workload in `@pulseos/domain`; the
`/org/[slug]/command-center` page — now also showing Milestone 10's real
delivery signals and commitment risk.

**Milestone 4 — Developer Focus Cockpit** (complete): explainable priority
engine (`rankWorkItemsForDeveloper` → `WorkRecommendation`) in
`@pulseos/domain`; the `/org/[slug]/focus` page.

**Milestone 5 — AI Foundation** (complete): `AgentRun`/`Approval`/
`AuditLogEntry` entities with repositories; `AIModelProvider` abstraction
(`AnthropicProvider` real-but-unverified-live, `MockAIModelProvider` runs
here); the Action Policy Engine (`classifyAction`); the orchestrator
(`askAi`) enforcing the full §18 contract in code; the read-only tool set;
layered context retrieval; the `/org/[slug]/ai` page.

**Milestone 6 — Jira** (complete): `IntegrationAccount`, `JiraProjectMapping`,
`JiraIssueSnapshot` entities; `JiraService` with `JiraCloudService`
(real-but-unverified-live) and `MockJiraService` (runs here); duplicate
detection; the write path (`proposeJiraAction` → `Approval` →
`decideApproval` → `executeApproval`), idempotent by construction; the
`/org/[slug]/integrations` and `/org/[slug]/approvals` pages.

**Milestone 7 — GitHub** (complete): `GitHubRepository`, `GitHubEvent`
(deliveryId-keyed idempotency), `PullRequestSnapshot` entities; `GitHubService`
with `GitHubAppService` (real JWT-signed App auth, unverified live) and
`MockGitHubService`; `verifyGitHubWebhookSignature` (real, fully verified —
pure crypto, no external system); `extractJiraKeys` deterministic correlation
(§29); `POST /api/webhooks/github`, tested at the route level for signature
rejection and idempotent redelivery.

**Milestone 8 — Document Upload** (complete): `Document`/`DocumentExtraction`
entities; `ObjectStorage` (`GcsObjectStorage` real-but-unverified-live,
`LocalDiskObjectStorage` runs here); real PDF per-page text extraction via
`unpdf` (pure JS, fully verified — no external system); deterministic
keyword-based extraction draft; `work.createFromDocument` wired into the same
Action Policy Engine/Approval path as Milestone 6; `/org/[slug]/documents`.

**Milestone 9 — Meeting Intelligence** (complete): `Meeting` (segments
embedded, same reasoning as `AgentStep`), `Commitment` entities;
`TranscriptionProvider` abstraction — no real vendor is named anywhere in the
architecture or `.env.example`, so only `MockTranscriptionProvider` exists
(a real adapter would be inventing an unrequested integration, not filling a
scaffolded one); `work.createFromMeeting` approval path; commitments recorded
directly (no approval needed — a record of what was said, not a write);
`/org/[slug]/meetings`. The core demo scenario (§4/§58) — meeting → bug
proposal → approval → Jira issue → developer's #1 focus — passes as one E2E
test composing Milestones 4/6/9.

**Milestone 10 — Risk + Focus Intelligence** (complete): `computeDeliverySignals`
(§30 — AT_RISK/REVIEW_WAITING/SUGGEST_READY_FOR_QA/QA_ASSIGNMENT_NEEDED/
ESCALATION_NEEDED) now consumes real `PullRequestSnapshot` data from
Milestone 7; `assessCommitmentRisk` consumes real `Commitment` data from
Milestone 9; `explainDeliverySignals` narrates deterministic reasons via
`AIModelProvider.generateText` — never invents beyond the reasons handed to
it. No new UI surfaces — wired into the existing Command Center page.

**Milestone 11 — QA** (complete): `qa-orchestrator.ts` — `proposeBugFromQaReport`
(report -> structured proposal -> duplicate check -> `Approval`, same
propose-then-approve path every other write uses) and `suggestTestScenarios`
(read-only, drafts scenarios from a task's requirement/acceptance criteria).
Wired into `write-orchestrator.ts`'s `executeApproval`. `markWorkItemTestFailed`
is now actually used by `changeWorkItemStatus` for the `FAILED` transition, so
`failedTestCount` (Ready to Test vs. Retest) increments for real.
`/org/[slug]/qa` workspace: five views (Ready to Test / Testing / Failed /
Retest / Release Ready), task view (requirement/acceptance criteria/evidence/PR
links — same "most recently updated project requirement" approach the Focus
page already uses, since no `WorkItem -> Requirement` link exists), AI
suggested tests, and the report-a-failure form with optional screenshot.
Screenshot upload reuses `meeting.upload`, added to the `QA` role (an
authorization-matrix change, reviewed and accepted this session per
AGENT_PROTOCOL.md). `proposeBugFromQaReport` authorizes on `work.create`
rather than `ai.execute` — that permission is PM/Manager/Owner-only elsewhere,
but reporting a bug is QA's normal job. Verified by a unit test
(`qa-bug-proposal-schema.test.ts`) and an integration test
(`qa-orchestrator.test.ts`: report -> proposal -> approval -> linked Bug
WorkItem, reject path, duplicate detection, permission refusal,
suggest-tests), plus a real `next build` (every new route compiles and appears
in the route manifest) and live unauthenticated requests confirming the auth
gate. No "test notes" persistence was added — the failure-report textarea
doubles as notes; no entity existed to extend, and building one felt
disproportionate to the MVP bar. Full-repo `lint`/`typecheck`/`build`/`test`
all pass. Not run against a signed-in browser session — no Java runtime is
installed here, so the Firebase emulators have never run, for this or any
prior milestone (gap #2 below).

## Implement Now

Nothing in progress. Milestone 12 has not been started.

## Do Not Touch

- Production deployment (Milestone 12)

## Next

Milestone 12 — Production Hardening.

---

## Known gaps carried forward

These are real and should be closed before any deployment:

1. **The Docker image has never been built** — Docker is not installed on the
   development machine, and no git remote exists, so CI has never run either.
2. **Firestore integration tests have never executed** — they require a Java
   runtime for the emulator, which is not installed. They skip loudly. Every
   Firestore repository is therefore unverified against a real Firestore —
   including the ones added across Milestones 5-11. No milestone has ever
   been driven by a signed-in user in a real browser session for the same
   reason.
3. **Invitations are not emailed.** The acceptance link is returned in the API
   response instead. Deliberately visible, not silent.
4. **No rate limiting yet** (§52). Audit logging is real as of Milestone 5.
5. **Real external adapters are unverified live**: `AnthropicProvider`,
   `JiraCloudService`/Jira OAuth, `GitHubAppService`/GitHub App auth,
   `GcsObjectStorage`. None have credentials configured in this environment,
   so the labelled mock adapter is what actually runs for each — exactly as
   `.env.example` documents. `EnvSecretStore` also cannot persist a token
   obtained at OAuth callback time (it only reads from the environment by
   design) — a Secret-Manager-backed `SecretStore` (Milestone 12) is required
   before the real Jira OAuth path can complete.
6. **No real transcription vendor is chosen.** Unlike the adapters above,
   there is no named vendor or scaffolded credential for speech-to-text
   anywhere in the architecture doc or `.env.example` — `MockTranscriptionProvider`
   is the only implementation, and it works by treating an upload as a
   plain-text transcript rather than performing real speech recognition.
   Choosing a vendor is a product decision, not something to invent here.
7. **`ActionMode` (SUGGEST/ASSISTED/AUTONOMOUS) is not yet configurable
   per-organization.** `classifyAction` implements §22's fixed "Initial
   policy" table only.
8. **Local `npm run lint`/`typecheck` can exceed Node's default heap** once
   run across the full monorepo (18 workspaces, type-aware — up from 11 at
   Milestone 6). Every package lints/typechecks clean individually;
   `NODE_OPTIONS=--max-old-space-size=6144` (or more) resolves it for a
   full-repo run. CI's actual behavior is unverified (gap #1 — CI has never
   run).
9. **§30's REVIEW_WAITING rule is simplified.** The real rule is "PR open +
   checks passed + review pending past threshold"; this implementation drops
   the "checks passed" precondition because Milestone 7's webhook handler
   only processes `pull_request` and `push` events, not `check_run`/
   `pull_request_review` — there is no real checks/review data to condition
   on, and fabricating it would violate §40's "never claim certainty beyond
   available data."

Milestones 1 and 2 changed authentication, authorization and multi-tenancy;
Milestone 6 added OAuth and a real external write path; Milestone 7 added a
second OAuth/App-auth flow and a public webhook endpoint; Milestone 11 added
`meeting.upload` to the `QA` role — all required human approval before merge
(AGENT_PROTOCOL.md, architecture §68), and Milestone 11's was given this
session.
