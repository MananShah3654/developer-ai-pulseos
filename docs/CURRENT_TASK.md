# Current Task

## Module

Milestone 12 — Production Hardening (in progress; real open items, see
"Known gaps carried forward"), Milestones 13-20 (the second "AI
workforce" arc, all eight **complete**), and now Milestone 21 —
Production Agent Runtime Closure (in progress), the first milestone of
a third, separate arc: `docs/milestones/PulseOS_10_of_10_Execution_Plan.md`
(Milestones 21-26), aimed at raising agent execution reliability,
product experience, visual differentiation, and YC product readiness
from "strong prototype" to production-grade. Architecture §82 records
this arc's own real scope, distinct from §73-81's 13-20 arc.

## Goal

Milestone 12 still open (see gaps). Milestones 13-20 all complete. See
`docs/milestones/milestone-12-production-hardening.md`,
`milestone-13-ai-workforce-foundation.md` through
`milestone-20-evaluation-production-governance.md` for that arc (see
the milestone table in `README.md`), and
`docs/milestones/PulseOS_10_of_10_Execution_Plan.md` for the new
21-26 arc now underway. Milestone 21 (Production Agent Runtime
Closure) closes real concurrency, delivery, and idempotency gaps in
the durable runtime (§76, Milestone 15) before Milestones 23-26's
product/visual/customer-validation work begins — the plan's own stated
sequencing rationale ("visual polish cannot compensate for an
unreliable demo"). See `docs/PRODUCTION_READINESS.md` for the 13-20
arc's cross-cutting readiness synthesis (predates this new arc; not
yet updated for Milestone 21 — see "Next").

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

Milestone 12 — Production Hardening, work done this session:

- **§52 security review, evidence-based** (a subagent walked every checklist
  item with file:line citations, not assertions — full report kept in this
  session's transcript, summarized here). 12 of 16 items were already PASS
  from prior milestones (server-side authorization, tenant isolation,
  Firebase token validation, webhook signatures, secret management, upload
  validation, schema validation, output encoding, no arbitrary AI HTTP
  access, no secrets in prompts, no cross-tenant search, audit logging).
  Two real vulnerabilities were found and fixed:
  - **OAuth "connect" CSRF.** `state` on the Jira/GitHub connect flows used
    to be just the org slug — public and guessable. An attacker could start
    their own OAuth attempt, then trick a legitimately-authorized victim
    into completing it, linking the *attacker's* Jira/GitHub account to the
    *victim's* org. Fixed with a random nonce bound to an httpOnly cookie
    set when the flow starts (`beginOAuthState`/`consumeOAuthState`,
    `apps/web/src/server/oauth-state.ts`), single-use, verified on
    callback. Tested as an attack (7 cases) in
    `apps/web/src/server/__tests__/oauth-state.test.ts`.
  - **Open redirect.** `/sign-in?next=<value>` handed the client-supplied
    value straight to `router.push` with no same-origin check. Fixed with
    `safeNextPath` in `apps/web/src/app/sign-in/page.tsx` — only a leading
    single `/` is honored.
  - Two PARTIAL findings addressed alongside: `import 'server-only'` added
    to `@pulseos/auth`/`@pulseos/database`'s `index.ts` (compile-time
    guard, was previously incidental-only); both packages' `package.json`
    gained the `server-only` dependency.
- **Rate limiting** (§52, previously entirely absent). `RateLimiter`
  port (`packages/database/src/rate-limit/`) with `FirestoreRateLimiter`
  (fixed-window, transactional, correct across Cloud Run instances) and
  `InMemoryRateLimiter` (single-process, what runs locally/in tests) —
  same real/local-adapter split as every other integration here.
  `enforceRateLimit(ctx, category)` (`apps/web/src/server/rate-limit.ts`)
  applied to AI-triggered actions (ask-AI, QA report/suggest, Jira propose,
  document/meeting upload, approval decisions — 20/min/org) and core
  writes (work items, projects, invitations — 60/min/org). Not yet applied
  to every remaining write route — these were prioritized as the ones that
  cost money or mutate external systems. Unit-tested
  (`in-memory-rate-limiter.test.ts`).
- **Usage tracking** (§54). `getUsageSummary`
  (`packages/application/src/services/usage-service.ts`) — a read-only
  aggregation over already-recorded data (AgentRun count/tokens/tool-call
  steps, meeting count/minutes from segment timestamps, document
  count/storage bytes), no billing, no new persisted entity.
  `GET /api/org/[slug]/usage`, `audit.read`-gated. Two honest,
  documented limitations: `toolCalls` is a proxy (EXECUTE-step count, not
  literal per-tool-call), and `inputTokens`/`outputTokens` undercount —
  only the `askAi`/`generateText` path records them; `generateStructured`
  (document/meeting/QA extraction and proposals) doesn't yet return usage
  data from the provider at all. Fixing that is a real, separate, small
  refactor (4 call sites) — not done this session, flagged as a follow-up
  rather than risked under time pressure. Tested
  (`usage-service.test.ts`, 6 cases including tenant scoping).
- **Retry/idempotency review** across every webhook and event consumer
  (§52 scope, not just prior milestones' call-outs). Findings: the GitHub
  webhook is already idempotent (deliveryId-keyed, Milestone 7) — nothing
  to fix. No Pub/Sub consumer exists to review —
  `workers/event-processing` is still an intentional Milestone-0 stub, and
  `InProcessEventPublisher` dispatches synchronously in-process with no
  redelivery semantics (confirmed zero `.subscribe()` callers anywhere in
  the repo). One real gap documented, not fixed: `POST .../documents` and
  `POST .../meetings` process synchronously with no idempotency key, so a
  client-side retry of the same upload could create a duplicate
  extraction/proposal set — lower risk today since nothing auto-retries
  this call, but real if it ever moves to an at-least-once worker queue.
- **CI/Docker finding** (corrects a stale claim in the old gap list):
  `.github/workflows/ci.yml` HAS run and passed — lint, typecheck, test,
  build, and a real `docker build` — against `main` at commit `5fc936c`
  (verified via the public GitHub API; no `gh` CLI available in this
  environment). It triggers on push to `main`, pull requests, and manual
  dispatch — **not** push to `dev`, so this session's `dev` work (and all
  of Milestone 11) has not yet been validated by CI in the cloud.
- **Docs pass**: `README.md`, this file, and `docs/security.md` (new
  sections: OAuth CSRF protection, rate limiting, open redirect; rewrote
  "Not yet implemented" to drop now-done items and add the real remaining
  ones) brought up to date. The other `/docs/*.md` files from §63
  (`domain-model.md`, `rbac.md`, `agent-system.md`, `action-policy.md`,
  `jira.md`, `github.md`, `meeting-processing.md`, `gcp-deployment.md`,
  `testing.md`) were **not** reviewed this session — still to do.

Full-repo `lint`/`typecheck`/`test` all pass (300 tests, up from 283;
`npm run build` was re-verified for `apps/web` via targeted `tsc`, not
re-run as a full production build this pass — it was already confirmed
clean for Milestone 11's changes and nothing since has touched build
config).

Not yet done for Milestone 12 as a whole (see the milestone's own exit
condition):

- Full §58 E2E scenario automated in CI (a composed E2E test exists,
  Milestones 4/6/9; whether it covers the *entire* §58 list — including
  the GitHub-event and QA legs — and whether it runs in CI, not just
  locally, needs to be confirmed next).
- Cloud Run deployment verified via the pipeline — blocked here (no GCP
  credentials) and gated on explicit human authorization regardless
  (AGENT_PROTOCOL.md, §60, §68) — not something to attempt from this
  environment.
- Production `SecretStore` (Secret Manager-backed) — required before a
  real Jira OAuth token exchange can persist.
- The `generateStructured` token-usage gap noted above.
- Full docs pass across the remaining `/docs/*.md` files.

Milestone 13 — AI Workforce Foundation, work done this session:

- Read all eight milestone-13-through-20 files (added directly by the repo
  owner, not by this session) before starting anything — they form a
  strict dependency chain (14 needs 13's definitions; 15's runtime is what
  16's coding agent runs on; 19 is UI over 13/14/15; 20 governs
  everything). Per each file's own "Rules for every milestone" and
  architecture §73, built only Milestone 13 this pass — not all eight.
- **Architecture design added first** (§74 AI Workforce: Agent & Skill
  Definitions, appended — never renumbering existing §1-73, which would
  break every `§N` cross-reference scattered through code comments), per
  each milestone file's own instruction: "if a required design is absent,
  update the architecture first."
- `AgentDefinition`/`SkillDefinition` (`packages/domain/src/agent-definition.ts`,
  `skill-definition.ts`) — governed *configuration*, no execution.
  Lifecycle `DRAFT → TESTING → ACTIVE ⇄ PAUSED → RETIRED` (terminal),
  enforced against a fixed transition table exactly like `WorkItem`'s.
  `permissions`/`requiredConnectors`/`actionType` are stored as plain
  strings at the domain layer, not `Permission`/`ActionType` — `@pulseos/domain`
  cannot depend on `@pulseos/auth` or `@pulseos/ai` (the dependency runs
  the other way for both), so those get validated at the application
  layer, the same boundary where `Permission` and every other domain type
  already meets `@pulseos/auth`.
- Repositories: `AgentRepositories` (in-memory + Firestore, same
  create/findById/update/listByOrganization shape as every other
  tenant-scoped repository pair in this codebase).
- `agent-service.ts` (`packages/application`) — `assertPermissionsWithinActor`
  is the core security requirement from §74: an actor can never grant an
  employee a permission they do not themselves hold, checked at every
  create/edit and re-checked at activation. `assertCanActivate` runs all
  four activation checks in order (skills exist → permissions within actor
  → connectors connected → budget sane), first failure named exactly.
  Every write is audited via the existing `AuditLogEntry` pattern.
- Two new permissions, `agent.read`/`agent.manage` — granted to
  `OWNER`/`MANAGER`/`PRODUCT_OWNER` (manage) and every *internal* role
  including `DEVELOPER`/`QA` (read); `CLIENT` gets neither, consistent
  with its existing "externally facing, no internal execution detail"
  exclusion. An authorization-matrix change — reviewed and accepted this
  session, same as Milestone 11's `meeting.upload` addition.
- Seven seed role templates (`packages/application/src/agent-templates.ts`)
  — static, code-owned reference data, never persisted directly. Every
  suggested skill's `actionType`/`approvalPolicy` pair is constructed to
  already match `@pulseos/ai`'s real `classifyAction` table (that
  cross-package consistency is not yet *enforced* at runtime — noted
  explicitly in architecture §74 as Milestone 14's job, once a skill is
  actually bound to a real assignment).
- `/org/[slug]/workforce` — minimal admin view per the milestone's own
  scope note ("sufficient to create and inspect definitions; the complete
  workforce UX belongs to Milestone 19"): list, create (blank or from a
  template), inspect, assign skills, move through the lifecycle.
- Tests: `agent-definition.test.ts` (12 cases — lifecycle transitions,
  RETIRED terminality, edit-while-live refusal) and `agent-service.test.ts`
  (8 cases — the exact scenario the milestone's exit criteria describes:
  create → assign skill/permissions/budget → activate → pause → audit
  history, plus the connector-gate, privilege-delegation boundary,
  non-admin refusal, and tenant-isolation cases).
- Full-repo `lint`/`typecheck`/`test` (320 passing, up from 300) and a
  full production `next build` all pass — every new route
  (`/org/[slug]/workforce`, `/api/org/[slug]/agents`,
  `/api/org/[slug]/agents/[agentId]`,
  `/api/org/[slug]/agents/[agentId]/status`, `/api/org/[slug]/skills`)
  appears in the build's route manifest.

Not yet done for Milestone 13 (see the milestone's own exit criteria):

- Not clicked through in a signed-in browser session — same pre-existing
  Java/emulator gap as every prior milestone (gap #2 below), not specific
  to this one.
- No dedicated tenant-isolation *route*-level test (the application-layer
  `agent-service.test.ts` covers isolation directly against the services;
  a route-level suite like `work-isolation.route.test.ts` would be the
  next layer, not done this pass).
- Milestone 14 (goal planning) is what actually exercises these
  definitions — nothing here has been used end-to-end by a real
  assignment yet, by design (Milestone 13 explicitly excludes execution).

Milestone 14 — AI COO Goal Planning and Delegation, work done this session:

- Architecture design added first (§75, appended after §74 for the same
  no-renumbering reason).
- `Goal`/`TaskPlan`/`Escalation` domain entities
  (`packages/domain/src/goal.ts`, `escalation.ts`) — `PlannedTask`/
  `TaskDependency`/`AgentAssignment` embedded on `TaskPlan`,
  `VerificationCriterion` embedded on `Goal`, matching this codebase's own
  established embedding convention (`AgentStep` on `AgentRun`,
  `MeetingSegment` on `Meeting`) rather than multiplying top-level
  collections for the milestone's literal 8-entity list. `Escalation`
  stays real/independent for its own cross-cutting query shape.
  `WORK_ITEM` external-link vocabulary gained a `GOAL` entry.
- `proposeGoalPlan` (`packages/ai/src/orchestrator/goal-orchestrator.ts`)
  — evidence gathering (existing `WorkItem`s in the goal's project),
  deterministic honest-floor draft, `generateStructured` refinement,
  deterministic skill-based matching against `ACTIVE` `AgentDefinition`s
  only, duplicate detection, full `AgentRun`/audit trail. Re-proposing
  supersedes rather than mutates.
- `goal-service.ts` (`packages/application`) — the non-AI half:
  `createGoalForContext`, `decideTaskPlanForContext` (the plan-approval
  gate that creates real `WorkItem`s, requiring both `goal.manage` and
  `work.create`), `setGoalCriterionSatisfiedForContext`,
  `closeGoalForContext` (refuses unless every criterion is satisfied —
  never just because tasks report done), escalation list/resolve.
- Two new permissions (`goal.read`/`goal.manage`) — authorization-matrix
  change, reviewed and accepted this session, same pattern as Milestones
  11/13.
- API routes for goals/plans/criteria/close/escalations; a light
  `/org/[slug]/goals` view (list/create/propose/approve/verify/close) —
  the milestone's own scope is planning mechanics, not UI, so this stays
  intentionally minimal.
- Tests: `goal.test.ts` (11 — lifecycle, `closeGoal` refusing unsatisfied/
  zero criteria, plan creation/decide/supersede/link),
  `goal-orchestrator.test.ts` (3 — the exact exit-criteria scenario: goal
  → grounded plan → active-employee match → approval → linked `WorkItem`s
  → refused-then-successful verification → completion; plus re-planning
  and a permission-boundary refusal), `goal-service.test.ts` (4 —
  permission/tenant-isolation boundaries). 338 tests passing total (up
  from 320).
- Full-repo `lint`/`typecheck`/`test`/`build` all pass.

Not yet done for Milestone 14:

- Not clicked through in a signed-in browser session (same pre-existing
  Java/emulator gap, gap #2 below).
- No dedicated route-level tenant-isolation suite (same gap noted for
  Milestone 13 — the application-layer tests cover isolation directly).
- "Accepts human edits" is implemented as a free-text `humanEdits` note
  captured at decision time, not structural task-by-task editing before
  approval — a human can currently only approve/reject the AI's proposal
  as a whole, or ask for a fresh plan via re-proposing. Editing individual
  tasks in place before deciding would be a reasonable follow-up, not
  something the exit criteria's own scenario strictly requires (it asks
  for edits to be "accepted," not for a specific editing UI).
- No automatic re-planning triggers (task failed, employee paused, budget
  insufficient) — explicitly deferred to Milestone 15 per architecture
  §75, which is what provides the event-driven infrastructure a trigger
  needs.

Milestone 15 — Durable Agent Runtime, work done this session:

- Architecture design added first (§76, appended after §75). Documents
  the entity-folding decision (`ToolInvocation` folded into
  `agentRunId`, `DeadLetterRecord` folded into a terminal `AgentJob`
  status — 1 real collection instead of the milestone's literal list),
  the queue abstraction, leasing/retry/checkpoint/dead-letter mechanics,
  the `plannedTask.execute` executor's `IN_REVIEW`-not-`DONE` decision,
  budgets, and what is explicitly not done.
- `AgentJob` domain entity (`packages/domain/src/agent-job.ts`) — status
  machine `QUEUED → LEASED → RUNNING → (SUCCEEDED | WAITING_APPROVAL |
  retry-with-backoff back to QUEUED | DEAD_LETTERED | CANCELLED)`,
  `Checkpoint`/`RunAttempt` embedded arrays, exponential backoff
  (`BASE_BACKOFF_MS=30000`), lease-expiry detection.
- Repositories (`agent-job-ports.ts`, in-memory + Firestore) — one new
  `@precontext` case documented: `listEligibleForLease` scans across
  organizations because a worker polls before any tenant context exists,
  the same justified exception already documented for a couple of other
  lookups.
- Queue abstraction (`packages/events`) — `QueueProvider` port,
  `CloudTasksQueueProvider` (real, unverified live — no GCP credentials
  here, same caveat as every real adapter since Milestone 6) and
  `InProcessQueueProvider` (runs here; correct only within one process,
  documented as such), selected by env-var presence like every other
  adapter pair.
- `AgentJobRuntime` (`workers/event-processing/src/agent-job-runtime.ts`)
  — deliberately holds **no in-memory state**; `runWorkerOnce` re-derives
  everything (lease ownership, attempt count, checkpoints) from the
  persisted `AgentJob` on every call, which is what makes "survives a
  worker restart" true by construction, not by luck. Proven by a test
  that crashes mid-run (job left `RUNNING` with an expired lease) and
  confirms a second worker reclaims and completes it with a fresh
  attempt, `leaseOwner` correctly `null` once the job reaches
  `WAITING_APPROVAL` (a paused job holds no active lease).
- `plannedTask.execute` executor
  (`workers/event-processing/src/planned-task-executor.ts`) — drives a
  `WorkItem` through its real, server-enforced transition table
  (`BACKLOG → TODO → IN_PROGRESS → IN_REVIEW`, not `DONE` — an
  AI-completed task claiming `DONE` without human review would bypass
  the oversight §22 and Milestone 11's QA workspace exist for; both
  illegal-transition bugs were caught by tests, not inspection).
- Wiring: `goal-service.ts`'s `decideTaskPlanForContext` now enqueues an
  `AgentJob` (idempotency key `plannedTask:${task.id}`) for every task
  with an assigned employee, closing the M14→M15 gap. A paused job
  resumes through the *existing* Approval path — a new
  `agentJob.completeTask` action type
  (`REQUIRES_APPROVAL` in `action-policy.ts`) dispatched from
  `write-orchestrator.ts`'s `executeApproval`, rather than a parallel
  resume mechanism — so a human always approves before a waiting job
  continues, same pattern as every other write in this codebase.
  `enqueueAgentJobForContext`/`resumeAgentJobForContext` live in
  `packages/application` (not the worker package) specifically so
  `packages/ai` can call resume without an illegal dependency on
  `workers/event-processing`.
- `POST /api/workers/agent-jobs` — the Cloud Tasks push target;
  shared-secret bearer auth via `timingSafeEqual` (a real, simpler
  alternative to full OIDC audience/issuer verification — documented
  limitation, not a silent gap, in both the route's own comment and
  gap #12 below).
- **Build fix, found by this session's own verification, not by the
  milestone spec**: `next build` failed with "Cannot find module as
  expression is too dynamic" the first time it ran against the new
  `@google-cloud/tasks` import — google-gax (which the client library is
  built on) resolves its proto files with requires webpack can't
  statically analyze. Fixed with `serverExternalPackages:
  ['@google-cloud/tasks']` in `apps/web/next.config.ts` — the standard
  fix for `@google-cloud/*` client libraries under Next.js: it leaves
  the import as a real Node `require` at runtime (which resolves fine)
  instead of asking webpack to bundle it; `output: 'standalone'` still
  traces and copies the package's files into the runtime image.
- Tests: `agent-job.test.ts` (15 — status machine, lease expiry,
  backoff, dead-lettering, checkpoints), `agent-job-runtime.test.ts`
  (5 — lease/execute/succeed, retry-with-backoff, dead-letter after max
  attempts, wait-for-approval, the worker-restart survival scenario).
  358 tests passing total (up from 338).
- Full-repo `lint`/`typecheck`/`test`/`build` all pass (verified after
  the `next.config.ts` fix above — the first build attempt failed, the
  rebuild succeeded).

Not yet done for Milestone 15:

- Not clicked through in a signed-in browser session (same pre-existing
  Java/emulator gap, gap #2 below) — nor has the Cloud Tasks path been
  exercised against a real queue (no GCP credentials, same gap as every
  real adapter since Milestone 6); only `InProcessQueueProvider` has
  actually run.
- No dedicated route-level tenant-isolation suite for the new
  `/api/org/[slug]/agent-jobs` route (same gap noted for Milestones
  13/14).
- No worker-fleet-level UI beyond the minimal `GET
  /api/org/[slug]/agent-jobs` listing route — a real jobs dashboard is
  Milestone 19's scope, not this one's.
- The webhook's shared-secret auth (vs. full Cloud Tasks OIDC
  verification) is a deliberate, documented simplification, not a
  planned follow-up within this arc — see gap #12.

Milestone 16 — Coding Agent Execution and Pull Request Delivery, work done this session:

- Architecture design added first (§77, appended after §76). Documents
  the AI-plan/deterministic-execution split (and why it means the
  executor never needs to call an `authorize()`-gated function, running
  as it does under §76's zero-permission system context), what's real
  vs. not in the isolation model, credential scoping, the
  internal-entities-are-the-source-of-truth repository check, and what's
  explicitly not done.
- `CodingRun` domain entity (`packages/domain/src/coding-run.ts`) —
  status machine `PENDING → PROVISIONING → RUNNING → (AWAITING_APPROVAL
  → PR_PROPOSED) | FAILED | CANCELLED | TIMED_OUT`, embedded
  `CodingRunStep`s (PLAN/FILE_CHANGE/COMMAND/TEST_RUN/SECURITY_SCAN) and
  `ChangedFile` stats — one real collection, same folding reasoning as
  `AgentJob`/`AgentRun`. Repositories (`coding-run-ports.ts`, in-memory +
  Firestore) follow the identical create/findById/update/list shape
  every other tenant-scoped repository pair here uses.
- New package `@pulseos/integrations-coding-runtime` — the
  `CodingRuntimeProvider` port and `LocalGitCodingRuntimeProvider`, the
  one real, functioning implementation (no external coding-runtime
  vendor is named anywhere in the architecture or `.env.example`, the
  same situation Milestone 9 already documented for transcription — see
  §77's own doc comment for the full reasoning). Real `git` subprocesses
  (no shell, so commit messages/paths can't be interpreted as separate
  commands), a strict command allowlist (`git`; `npm` restricted to
  `ci`/`install`/`run`/`test` — deliberately no `node`, which would be an
  unrestricted JS-execution escape hatch and isn't needed by anything
  here), a stripped child environment (secrets are absent, not merely
  unused), a wall-clock timeout with process kill, and output redaction
  (known credential values plus generic secret-shaped patterns) before
  anything is persisted. Auto-bootstraps a local bare git repository as
  its "remote" when no real `https://` URL is given — the same
  "genuinely-working local stand-in" reasoning `LocalDiskObjectStorage`
  already applies to GCS.
- `GitHubService` gained its first real write capability (§28 extension):
  `createPullRequest`, implemented for real in `GitHubAppService`
  (unverified live, same caveat as every real GitHub call since
  Milestone 7) and for real in `MockGitHubService` (refuses a second PR
  from the same branch — a real 422-shaped rejection, not a stub).
  `exchangeForInstallationToken` gained optional repository/permission
  scoping, and a new `revokeInstallationToken` — "mint short-lived,
  least-privilege repository credentials for the specific assignment"
  and revoke them at teardown, both real, both unverified live.
- `startCodingAssignment` (`packages/ai/src/orchestrator/coding-orchestrator.ts`)
  — the entire AI-plan half in one authorized call: validates the
  assignment (active employee, org-connected repository via a
  tenant-scoped lookup — never a free-text repo name, no already-active
  run on this work item), drafts a `CodeChangePlan` (honest floor: a
  tracking note under `docs/developer-agent/`, refined by
  `generateStructured`), creates the `CodingRun`, and enqueues a
  `codingAssignment.execute` `AgentJob` (§76) with the plan already on
  its payload — specifically so the executor, which later runs under
  §76's zero-permission `systemContextForJob`, never needs to
  self-authorize.
- `executeCodingAssignment` (`workers/event-processing/src/coding-run-executor.ts`)
  — the deterministic half. First pass (never resumed mid-workspace, since
  a crashed attempt's temp directory isn't something a different worker
  can pick back up): mints a scoped credential when real GitHub App
  config exists, provisions the workspace, scans the plan's file content
  for secret-shaped strings *before* writing anything to disk, applies
  the changes, runs `npm test` if the cloned repo has one, diffs, commits,
  pushes, tears the workspace down (revoking the credential), and
  requests a real `Approval` (`code.proposePullRequest`,
  `REQUIRES_APPROVAL` in `action-policy.ts`) — pushing the branch itself
  is not approval-gated (isolated, reversible, nobody sees it yet);
  opening the PR is, per the milestone's own "require human review for
  pull requests." Resume (`write-orchestrator.ts`'s `executeApproval`,
  one more case alongside `agentJob.completeTask`) is a single
  lightweight `createPullRequest` call plus a `PullRequestSnapshot` and a
  `GITHUB_PULL_REQUEST` external link on the `WorkItem` (Milestone 7's
  own link type) — no workspace needed for this half at all.
  `production.mergePullRequest` has been `FORBIDDEN` since Milestone 5;
  nothing here ever grew a method policy would refuse anyway.
- New routes: `POST`/`GET
  /api/org/[slug]/work-items/[workItemId]/coding-assignments` (start an
  assignment; list runs for a work item) and `GET
  /api/org/[slug]/coding-runs/[codingRunId]` (one run's full evidence
  chain). `agent.manage` + `work.assign` gated, `AI_ACTION` rate-limited.
  No dedicated UI surface — same "ahead of Milestone 19" deferral §76
  already applied to `/api/org/[slug]/agent-jobs`.
- Full verification caught a real test-design bug, not a code one: the
  first end-to-end test run (using deterministic, test-reset-every-run
  ids) reused the exact same local git remote path and branch name a
  prior run had already pushed to, and the second run's push was
  correctly rejected as non-fast-forward — the executor was right, the
  test's ids weren't unique enough for a runtime that (correctly, by
  design) persists its local git remote per repository. Fixed by giving
  the test's seeded repository a run-unique id.
- Tests: `coding-run.test.ts` (9 — lifecycle, terminal-state refusal,
  steps/changed-files, PR proposal), `local-git-coding-runtime-provider.test.ts`
  (6 — real bootstrap/clone/branch, real diff/commit/push plus teardown,
  command allowlist and npm-subcommand allowlist refusal, a real timeout
  kill), `redact.test.ts` (9 — known-secret and generic-pattern
  redaction, PEM blocks, statelessness across calls, the pre-write secret
  scan), `mock-github-service.test.ts` (3 — real PR creation, the
  required duplicate-PR-on-the-same-branch refusal, a second PR from a
  different branch succeeding), `coding-run-executor.test.ts` (4 — the
  full exit-criteria scenario against a real local git remote, plus
  unauthorized-repository, duplicate-active-assignment, and
  permission-boundary refusals). 31 new tests (389 total, up from 358).
- Full-repo `lint`/`typecheck`/`test`/`build` all pass.

Not yet done for Milestone 16:

- Not clicked through in a signed-in browser session (same pre-existing
  Java/emulator gap, gap #2 below) — nor has the real GitHub App /
  Cloud Tasks path been exercised live (no credentials, same gap as
  every real adapter since Milestone 6); only the local git remote and
  `InProcessQueueProvider` have actually run.
- No container/VM-level sandbox (no Docker available here) — isolation
  is real at the process/command/environment level, documented as a
  genuine limitation in §77, not silently assumed away.
- No repository-content-aware planning: the model never sees the actual
  codebase before proposing a change (the workspace doesn't exist yet at
  proposal time) — the deterministic draft is deliberately conservative
  for this reason. A real "reads the repo first" capability is a deeper
  follow-up, not this milestone's vertical slice.
- Review-feedback-as-a-new-versioned-run (the milestone's own scope
  note) is not implemented — nothing here re-runs a coding assignment in
  response to PR review comments yet. A real follow-up once Milestone
  17's provenance graph exists to link the versions together.
- No dedicated route-level tenant-isolation suite for the two new
  routes (same gap noted for Milestones 13/14/15).

Milestone 17 — Unified Work Graph, work done this session:

- Architecture design added first (§78, appended after §77). Documents
  which "first-class entities" the milestone's own list already exist
  under a different name (`Goal` for "BusinessGoal," `Commitment` for
  "Decision" — reused as graph nodes directly, not duplicated), which
  two are genuinely new (`TestRun`, `Outcome`), which three vocabulary
  entries have no real backfill source yet (`BLOCKS`, `DEPLOYED_AS`,
  `CAUSED` — declared, not implemented, since nothing in this codebase
  produces blocking/deployment/incident data today), the fixed edge
  directions (documented once, not left ambiguous), and why traversal's
  authorization is structural rather than a new per-record ACL layer.
- `WorkRelation` (`packages/domain/src/work-relation.ts`) — one generic,
  typed edge: source/relation/target, provenance (`HUMAN_CONFIRMED`/
  `SYSTEM_DERIVED`/`AI_INFERRED`), confidence (0-1), a validity window
  instead of a delete on invalidation (history stays queryable — same
  "append, don't destroy" reasoning `TaskPlan.supersede` and
  `AgentJob.checkpoints` already use). `TestRun`/`Outcome`
  (`test-run.ts`/`outcome.ts`) — the two genuinely new node types.
  Repositories (`work-graph-ports.ts`, in-memory + Firestore) bundle all
  three, same shape as `GoalRepositories`.
- `work-graph-service.ts` (`packages/application`):
  `recordWorkRelation` (dedup-or-create, not permission-gated itself —
  a side effect of an already-authorized write, same reasoning
  `enqueueAgentJobForContext` documents), `invalidateWorkRelationForContext`
  and `backfillWorkRelationsForOrganization` (both `project.manage`-gated),
  `traverseWorkGraph` (`work.read`-gated, structural tenant isolation —
  every repository call is `ctx`-scoped, so a cross-org relation is never
  fetched), `recordTestRunForContext`/`recordOutcomeForContext` (both
  `work.change_status`-gated).
- `changeWorkItemStatus` itself was deliberately **not** touched — it's
  depended on by 13 files across three packages and two workers, and a
  new required dependency there would have forced all of them to change.
  Instead, the one route that can trigger a real QA verdict
  (`PATCH /api/org/[slug]/work-items/[workItemId]`) detects a
  `TESTING → DONE`/`FAILED` transition specifically and calls
  `recordTestRunForContext` instead of the generic status-change path;
  every other transition through that same route is untouched.
- Backfill derives every edge from already-persisted state: work-item
  assignment, Jira/GitHub-PR external links, meeting commitments (via
  `Commitment.linkedWorkItemIds`), coding runs, test runs, outcomes —
  and the QA workspace's own "most recently updated project requirement"
  heuristic (`qa-workspace.tsx`), reused rather than reinvented, marked
  with reduced confidence (0.5, not 1.0) since it's a project-level
  heuristic and not a real per-item foreign key. Idempotent — a re-run
  creates nothing new (verified by test).
- The AI orchestrator's tool set gained `work.getGraphContext` — a work
  item's graph neighborhood, available to the model the same way
  `work.get`/`work.search` already are (defined but not yet part of
  `askAi`'s own fixed OBSERVE/UNDERSTAND sequence, which stays org-wide,
  not per-item). Added as an *optional* field on `AskAiDeps` specifically
  so no existing caller or test needed to change.
- New routes: `POST /api/org/[slug]/work-graph/backfill`,
  `GET /api/org/[slug]/work-items/[workItemId]/graph` (depth/direction
  query params), `POST /api/org/[slug]/work-items/[workItemId]/outcomes`.
  No dedicated UI — same "ahead of Milestone 19" deferral §76/§77 already
  apply to their own state.
- Tests: `work-relation.test.ts` (7), `test-run.test.ts` (2),
  `outcome.test.ts` (4) — domain lifecycle/validation/dedup-key tests.
  `work-graph-service.test.ts` (7) — the exit-criteria scenario (one
  seeded task traversed meeting-decision → requirement → work-item →
  assignee → PR/coding-run → QA-test → outcome, every edge asserted for
  provenance/confidence), backfill idempotency, relation dedup,
  invalidation (queryable directly, excluded from a fresh traversal),
  tenant isolation, and permission-boundary refusals. 20 new tests (409
  total, up from 389).
- Full-repo `lint`/`typecheck`/`test`/`build` all pass.

Not yet done for Milestone 17:

- Not clicked through in a signed-in browser session (same pre-existing
  Java/emulator gap, gap #2 below).
- `Message` (communication/chat) and `Build`/`Deployment`/`Incident` as
  persisted entities — no real data source exists for any of them yet
  (Milestone 18 hasn't shipped a comms connector; no CI/deployment/
  incident integration exists anywhere in this codebase). The relation
  vocabulary reserves the slots; nothing backfills them today.
- No eager incremental relation-writing at the *existing* write paths
  that already produce backfillable relationships (goal→work-item
  assignment, Jira/GitHub correlation, meeting commitments) — only the
  two new writes this milestone adds (`TestRun`/`Outcome`) create
  relations incrementally. Backfill covers the same ground and is safely
  re-runnable; a real, scoped follow-up, not a silent gap (§78 explains
  the `WorkServiceDeps` blast-radius reasoning in full).
- No dedicated route-level tenant-isolation suite for the three new
  routes (same gap noted for Milestones 13/14/15/16) — though
  `traverseWorkGraph`'s own tenant-isolation test covers the service
  layer directly.
- No graph-backed UI page.

Milestone 18 — Knowledge and Communication Connectors, work done this session:

- Architecture design added first (§79, appended after §78). Documents
  the scope cut from the milestone's own literal 6-connector list down
  to "at least one knowledge, at least one communication" (its own exit
  condition's actual wording) — Confluence and Slack — behind one
  generalized contract Teams/Loom/Outlook/Gmail can repeat later; the
  one-normalized-entity decision (`KnowledgeItem`, not a `ConfluencePage`
  + a `Message`); why source-ACL preservation is a real, documented
  limitation rather than a fake guarantee (no per-external-user identity
  mapping and no per-project read gate exist anywhere in this codebase —
  building one for `KnowledgeItem` alone would be a new authorization
  capability, not a connector feature).
- `IntegrationProvider` (§10) widened to declare all six connectors
  (`CONFLUENCE`/`SLACK`/`TEAMS`/`LOOM`/`OUTLOOK`/`GMAIL`) — an
  authorization-adjacent, non-breaking vocabulary change; caught one real
  fallout from it during typecheck: the Milestone 13 workforce UI's own
  local `Connector` union type needed widening too (`workforce-workspace.tsx`).
- `KnowledgeItem`/`ConnectorSyncState` domain entities
  (`packages/domain/src/knowledge-item.ts`/`connector-sync-state.ts`) —
  one normalized shape for ingested content regardless of source, one
  cursor/health tracker regardless of connector. `WorkRelation` (§78)
  gained `KNOWLEDGE_ITEM` as a node type and `MENTIONS` as a relation
  type. Repositories (`knowledge-ports.ts`, in-memory + Firestore) follow
  the same shape as every other tenant-scoped pair here.
- Two new permissions, `knowledge.read`/`knowledge.manage` — granted to
  `OWNER`/`MANAGER`/`PRODUCT_OWNER` (manage) and every internal role
  including `DEVELOPER`/`QA` (read); `CLIENT` gets neither, same pattern
  as `agent.*`/`goal.*`. An authorization-matrix change, reviewed and
  accepted this session per AGENT_PROTOCOL.md.
- New packages `@pulseos/integrations-confluence`/`@pulseos/integrations-slack`
  — `ConfluenceService`/`SlackService` ports, `ConfluenceCloudService`
  (real Confluence Cloud REST, HTTP Basic auth via email + API token)/
  `SlackApiService` (real Slack Web API, Bearer token — distinguishes a
  revoked-token error from a generic one) both unverified live, and
  `MockConfluenceService`/`MockSlackService` (what actually run here —
  real cursor-based pagination, a `revokeToken()` test seam for the
  required revoked-token scenario). `verifySlackWebhookSignature` — real,
  pure crypto (`v0:timestamp:body` HMAC-SHA256, 5-minute replay window),
  same category as `verifyGitHubWebhookSignature`.
- `knowledge-service.ts` (`packages/application`) —
  `connectKnowledgeConnector`/`disconnectKnowledgeConnector` (reuse the
  existing `connectIntegration`/`disconnectIntegration` domain functions
  from Milestone 6, no new OAuth machinery invented), `syncKnowledgeScope`
  (bounded to `MAX_PAGES_PER_SYNC = 20`, an explicit `scopeKey` — "do not
  ingest an entire tenant" is structural), normalizes into `KnowledgeItem`
  (dedup via `externalId`, refresh not duplicate on resync), correlates
  deterministically (a Jira-key regex match against an existing
  `WorkItem`'s linked issue — `AI_INFERRED`/fuzzy correlation explicitly
  not attempted), records `ConnectorSyncState` success/failure.
  `listKnowledgeItemsForProject` — the evidence read path.
- New routes: `POST /api/org/[slug]/knowledge/connect`,
  `POST .../knowledge/[integrationAccountId]/sync`,
  `POST .../knowledge/[integrationAccountId]/disconnect`,
  `GET /api/org/[slug]/projects/[projectId]/knowledge-items`,
  `POST /api/webhooks/slack` (real signature verification, answers
  Slack's real `url_verification` handshake; further event processing is
  acknowledged but not yet acted on — see "Not yet done"). No dedicated
  UI — same "ahead of Milestone 19" deferral as every prior milestone's
  own new surfaces.
- **Full verification caught a real, pre-existing gap, not a new bug**:
  `mock-github-service.test.ts` (added in Milestone 15) called
  `github.listPullRequests('repo_demo')` with an argument the mock's own
  0-parameter signature doesn't accept — a real `tsc` error that a prior
  session's `npm run typecheck` run apparently didn't surface (or
  wasn't read carefully enough to catch — the workspace-level script
  can print a nested workspace's failure yet still report exit code 0
  overall, confirmed while investigating this). Fixed by dropping the
  argument to match the mock's real signature. A concrete reminder to
  grep full-repo typecheck output for `error TS`/`npm error` rather than
  trusting the exit code alone — done for the rest of this milestone's
  own verification and going forward.
- Tests: `knowledge-item.test.ts` (4), `connector-sync-state.test.ts`
  (3) — domain lifecycle/validation. `mock-confluence-service.test.ts`
  (2)/`mock-slack-service.test.ts` (3) — the shared connector-contract
  shape (empty-scope, cursor pagination) plus Slack's revoked-token
  scenario. `webhook-signature.test.ts` (6) — signature/timestamp/replay
  attack tests. `knowledge-service.test.ts` (6) — the exit-criteria
  scenario (connect → sync → normalize → correlate → evidence-backed
  graph traversal), duplicate/out-of-order-event handling, revoked-token
  handling, disconnect cleanup, permission and tenant-isolation
  refusals. 24 new tests (433 total, up from 409).
- Full-repo `lint`/`typecheck`/`test`/`build` all pass.

Not yet done for Milestone 18:

- Not clicked through in a signed-in browser session (same pre-existing
  Java/emulator gap, gap #2 below) — nor has a real Confluence site or
  Slack app been exercised live (no credentials, same gap as every real
  adapter since Milestone 6); only the mock adapters have actually run.
- Teams, Loom, Outlook/Calendar, Gmail/Calendar connectors — the
  vocabulary slot exists (`IntegrationProvider`); no adapter does. A
  repeat of this milestone's own pattern for a later milestone, not a
  redesign.
- The Slack webhook route acknowledges every real event but does not yet
  trigger an incremental sync from it — `syncKnowledgeScope` is callable
  on demand only. Wiring push events to real-time sync, and/or a
  recurring scheduled sync via §76's durable runtime, needs a scheduler
  (Cloud Scheduler) this environment has no more access to than Cloud
  Tasks itself.
- AI-assisted (fuzzy/semantic) correlation beyond the deterministic
  Jira-key match — explicitly deferred, needs a real `AIModelProvider`
  call this pass doesn't add.
- Per-external-user source-ACL enforcement — a real, honestly documented
  limitation (§79's own section on it), not a silent gap. `KnowledgeItem`
  reads are organization-level (`knowledge.read`), the same authorization
  granularity as every other entity in this codebase.
- No dedicated route-level tenant-isolation suite for the four new
  routes (same gap noted for Milestones 13/14/15/16/17) — though
  `knowledge-service.test.ts`'s own tenant-isolation case covers the
  service layer directly.

Milestone 19 — AI Workforce Workspace, work done this session:

- Architecture design added first (§80, appended after §79). Anchors
  scope to the milestone's own exit condition (narrower than its long
  feature list) and names exactly which three verbs in it had no real
  UI yet — monitoring a durable run, resolving an escalation, the
  explicit status vocabulary — versus what already had a real backend
  since Milestones 13-18 and just needed wiring.
- `listAgentActivity` (`packages/application/src/services/agent-activity-service.ts`)
  — an AI employee's current `AgentJob`s/`CodingRun`s, filtered by
  `agentDefinitionId`. A standalone deps type, not a new required field
  on `AgentServiceDeps` (depended on by every agent-lifecycle call
  site) — same blast-radius reasoning §78 documents for
  `WorkServiceDeps`. `GET /api/org/[slug]/agents/[agentId]/activity`
  exposes it.
- The explicit nine-label status vocabulary
  (`apps/web/src/lib/workforce-status.ts`) — a presentation-layer
  mapping over `AgentJob`/`CodingRun`/`TaskPlan`'s own real statuses,
  not a new persisted entity. `Blocked`/`Verifying` are declared,
  unmapped — no real backing state for either exists today.
- Workforce page: employee profile gained a "Current runs and history"
  panel (fetches `.../activity` client-side, renders with the status
  vocabulary); Hire form gained budget fields
  (`maxRequestsPerDay`/`maxCostUsdPerMonth` — `AgentDefinition.budget`
  already existed and was already enforced by §76's daily-budget check;
  the form simply never exposed it). The `/api/org/[slug]/agents` POST
  route now accepts `budget` in its body.
- Goals (AI COO) page: task dependencies resolved to real titles (not
  raw ids), the plan's `estimatedCostUsd` rendered (the API already
  returned it), an assigned task links to its employee's Workforce
  profile, and a working "Resolve" button on open escalations — wired to
  `resolveEscalationForContext`, which has existed since Milestone 14;
  the UI never called it until now.
- QA workspace: a new "AI employee activity" panel shows a `CodingRun`'s
  live status and PR link (once one exists) next to Milestone 11's
  requirement/evidence panel — real "current agent activity" and
  "expected completion proof" for whichever task an AI employee is
  actively working, sourced via `listCodingRunsForWorkItem` (Milestone
  16) per QA item.
- Universal Work Inbox (`/org/[slug]/inbox`,
  `apps/web/src/lib/inbox.ts` + `inbox-list.tsx`) — unifies WorkItems
  actually needing action (`BLOCKED`/`FAILED`/`READY_FOR_QA`/`TESTING`,
  assigned to the caller), pending Approvals, and open Escalations into
  one priority-ordered list. Deliberately does **not** re-fetch and
  re-deduplicate Jira tasks/GitHub reviews/QA failures/meeting
  commitments a second time — this system already funnels every one of
  those into a `WorkItem` (Milestones 6/7/9/11/17's own correlation
  machinery); the Inbox reads what that dedup already produced. Added to
  the org nav, gated on `work.read`.
- Verified (not newly built) that "a developer sees the related task
  context without access to admin-only workforce configuration" already
  held: the Workforce page's `canManage` is `agent.manage`; `agent.read`
  alone (every internal role, `DEVELOPER`/`QA` included) grants
  read-only access to the same page with every mutation control hidden.
- Tests: `workforce-status.test.ts` (4 — every real status maps to a
  declared label, every declared label has a real class),
  `inbox.test.ts` (5 — merge/priority/empty-state logic), both pure
  functions testable under this repo's existing node-environment vitest
  config, zero new test infrastructure. `agent-activity-service.test.ts`
  (7 — real per-employee filtering, plus an authorization sweep across
  admin/manager/developer/QA/viewer-shaped roles). 16 new tests (449
  total, up from 433).
- Full-repo `lint`/`typecheck`/`test`/`build` all pass.

Not yet done for Milestone 19:

- Not clicked through in a signed-in browser session (same pre-existing
  Java/emulator gap, gap #2 below).
- The full "Hire AI Employee" wizard's remaining fields — objective,
  tools, a knowledge-scope UI, approval-rule authoring, triggers, and a
  "test task" execution step. `AgentDefinition.knowledgeScope` already
  exists and is settable via the API; only budget was added to the form
  this pass. A real, scoped follow-up.
- No jsdom/React Testing Library harness — real component-render tests,
  an end-to-end browser flow, and accessibility tests are not
  implemented. An honest, newly-named gap (see gap #23 below), the same
  class of limitation as "no signed-in browser session" this whole
  session has carried since Milestone 1.
- `Blocked`/`Verifying` in the status vocabulary have no real backing
  state — declared, unmapped, same "reserve the slot" treatment as
  `BLOCKS`/`Message` elsewhere in this arc.
- Real per-run cost display beyond a plan's `estimatedCostUsd` — depends
  on the still-open `generateStructured` usage-tracking gap (§54/
  Milestone 12), unchanged by this milestone.
- No dedicated route-level tenant-isolation suite for the one new route
  (same gap noted for Milestones 13/14/15/16/17/18).

Milestone 20 — Evaluation, Observability, Budgets, Production
Governance, work done this session (the final milestone in the 13-20
arc):

- Architecture design added first (§81, appended after §80). Names the
  scope cut explicitly: this milestone's own long feature list (a full
  observability/metrics stack, an 8-level budget hierarchy, cost-based
  budget tracking) is narrowed to what its exit condition concretely
  requires.
- `OrganizationBudget` (`packages/domain/src/organization-budget.ts`)
  — `setOrganizationBudget`/`isOrganizationBudgetExceeded`, a
  request-count cap. Repository ports + in-memory/Firestore
  implementations
  (`packages/database/src/repositories/organization-budget-ports.ts`).
  `OrganizationBudgetServiceDeps`/`getOrganizationBudget`/
  `setOrganizationBudgetForContext`
  (`packages/application/src/services/organization-budget-service.ts`)
  authorize on the existing `organization.read`/`organization.manage`
  permissions — no new permission added. `GET`/`PUT
  /api/org/[slug]/budget` exposes it.
- Real enforcement, not just storage: `workers/event-processing/src/agent-job-runtime.ts`'s
  `runWorkerOnce` gained `isWithinOrganizationBudget`, checked right
  after `isEligibleToLease` and before the existing per-agent
  daily-budget check — an over-budget organization's job stays
  `QUEUED` rather than being leased. Proven by two new tests: a
  configured budget stops an over-budget run; an organization with no
  configured budget is never limited. `AgentJobRuntimeDeps` gained a
  required `organizationBudgets` field — both existing test suites
  that build this deps object
  (`agent-job-runtime.test.ts`/`coding-run-executor.test.ts`) were
  updated.
- Rate limiting (`apps/web/src/server/rate-limit.ts`) gained `AUTH`
  (10/60s, keyed by client IP) and `WEBHOOK` (120/60s, keyed by
  repository/channel) categories, plus `enforceRateLimitByKey` for
  routes with no `TenantContext` yet — the existing `@precontext`
  justification pattern (already used for `listEligibleForLease`,
  GitHub webhook org resolution). Wired into `POST
  /api/auth/session` and `POST /api/webhooks/github` (placed after
  signature verification, before repository lookup, so an unsigned
  request never consumes rate-limit budget).
- `FallbackAIModelProvider`
  (`packages/ai/src/providers/fallback-provider.ts`) — wraps a primary
  `AIModelProvider` with a fallback; `generateText`/`generateStructured`
  catch a primary failure and return the fallback's result (calling an
  optional `onFallback` hook); `streamText` only falls back before
  yielding anything — a mid-stream failure propagates, since
  already-streamed output can't be un-sent. 6 tests. Required adding
  `@pulseos/integrations-coding-runtime` as an explicit dependency to
  `packages/ai/package.json` — a real correctness gap caught while
  authoring this milestone's test file (it was previously resolving
  only via npm workspace hoisting, not a declared dependency).
- `traceGoal`
  (`packages/application/src/services/goal-trace-service.ts`) —
  authorizes on the existing `goal.read`, returns one `GoalTrace`
  (task plans, agent runs, approvals, audit-log entries, coding runs,
  escalations) for a goal. The first draft incorrectly assumed
  `AgentRun` carries its own `correlationId`; it doesn't — only
  `AgentJob`/`Approval`/`AuditLogEntry` do. Corrected to resolve via
  `AgentJob.correlationId === goalId` first, then that job's own
  `agentRunId`. `GET /api/org/[slug]/goals/[goalId]/trace` exposes it.
- A real, versioned (`eval-dataset.v1`) evaluation suite
  (`packages/ai/src/evaluation/`: `types.ts`, `scorer.ts`) — 6
  dimensions (grounding, tool choice, permission compliance,
  completeness, cost, verification), 9 categories (planning, skill
  selection, evidence grounding, duplicate prevention, bug extraction,
  tool use, coding, verification, refusal/escalation). Expressed as
  ordinary vitest tests: `table-driven-scenarios.test.ts` (34 —
  `classifyAction`, `ALLOWED_COMMANDS`, `containsLikelySecret`,
  `WorkItem`/`CodingRun`/`AgentJob` transition-table refusals,
  `findDuplicateCandidates`) and `orchestrator-scenarios.test.ts` (8 —
  real `proposeGoalPlan`/`proposeBugFromQaReport` calls). 42 scenarios
  total, exceeding the milestone's own 30-50 requirement. Because CI
  already runs `npm test` on every push/PR, this is a real regression
  gate with zero new CI wiring — a table-driven case requiring
  `production.deploy` to classify `FORBIDDEN` directly satisfies the
  exit condition's own literal example.
- Five runbooks (`docs/runbooks/`): failed jobs and dead letters,
  model/token failures and runaway cost, a compromised connector, a
  coding-runtime incident, and data deletion — each grounded in this
  codebase's real entity names and mechanisms (§74-§81), naming real
  gaps (no self-service org-delete, no container sandbox) honestly
  rather than assuming them solved.
- `docs/PRODUCTION_READINESS.md` — a per-dimension synthesis (security,
  reliability, cost, observability, testing, deployment) built from
  this session's actual verification evidence (503 passing tests, 0
  typecheck errors, lint/build results), cross-referenced against this
  file's own "Known gaps carried forward" list.
- Tests: `organization-budget.test.ts` (4), `fallback-provider.test.ts`
  (6), `table-driven-scenarios.test.ts` (34),
  `orchestrator-scenarios.test.ts` (8), plus 2 new
  `agent-job-runtime.test.ts` cases proving the budget hard-stop — 54
  new tests (503 total, up from 449).
- Full-repo `lint`/`typecheck`/`test`/`build` all pass (test: 503
  passed, 0 failed, 10 skipped; typecheck: 0 `error TS` in raw output,
  not just exit code).

Not yet done for Milestone 20:

- Cost-based (dollar-amount) budget enforcement — blocked on the
  still-open `generateStructured` token-usage gap (Milestone 12); a
  request-count cap is the real, honest substitute this milestone
  ships instead.
- The full multi-level (org → team → employee → goal) budget
  hierarchy some milestone specs describe — a single
  per-organization request-count cap is what's real today.
- A metrics/tracing backend (Prometheus, OpenTelemetry, Cloud
  Monitoring, or equivalent) — no vendor is named anywhere in the
  architecture doc or `.env.example`, the same "don't invent an
  unscaffolded integration" reasoning already applied to
  transcription (gap #6). `AuditLogEntry` plus the new runbooks are
  what exists today.
- The new runbooks have not been rehearsed against a live incident in
  this environment — a tabletop read-through, not a drill.
- No dedicated route-level tenant-isolation suite for the two new
  routes (same gap noted for Milestones 13-19).
- Not clicked through in a signed-in browser session (same
  pre-existing Java/emulator gap, gap #2).

Milestone 21 — Production Agent Runtime Closure, work done this
session (the first milestone of the new 21-26 arc,
`docs/milestones/PulseOS_10_of_10_Execution_Plan.md`):

- Architecture design added first (§82, appended after §81). Names
  which of the plan's own acceptance criteria this environment can
  actually prove (an in-memory concurrency test exploiting Node's real
  event-loop semantics) versus which need infrastructure this
  environment has never had (a 72-hour staging soak, a live OIDC
  round-trip, a real-Firestore 20-way race) — the latter named as
  still-open, not faked.
- **Atomic leasing**: `AgentJobRepository.tryLease` replaces the old
  peek-then-separately-`update` leasing (`runWorkerOnce` in
  `workers/event-processing/src/agent-job-runtime.ts`) — a real
  concurrency bug where two workers racing could both pass the peek
  before either wrote, letting the second `update` silently clobber
  the first. In-memory: a single synchronous critical section (no
  `await` inside it — genuinely atomic under Node's event loop, not a
  simulated guarantee). Firestore: a real `runTransaction`, the same
  primitive `organizationSlugs` already uses for slug uniqueness.
  Proven by a 20-concurrent-worker race test asserting the job's real
  side effect (its executor) ran exactly once.
- **Atomic idempotent enqueue**: `AgentJobRepository.
  createIfAbsentByIdempotencyKey` replaces the old
  `findByIdempotencyKey` + `create` two-step in
  `enqueueAgentJobForContext` (`packages/application/src/services/agent-job-service.ts`)
  — the same race, one layer up. Firestore: a new
  `agentJobIdempotencyKeys` lock-document collection, same pattern as
  above.
- **Pause prevents leasing**: `runWorkerOnce` now checks the assigned
  `AgentDefinition`'s status (`isEmployeeAvailableToLease`) before
  leasing — a `PAUSED` employee's already-queued job now stays queued,
  closing the gap where pausing only ever blocked *new* assignment
  creation (`coding-orchestrator.ts`), never an already-queued job.
  Already-`RUNNING` work is not interrupted mid-flight.
- **Automatic dead-letter escalation**, scoped honestly: when a job
  exhausts every retry, `runWorkerOnce` now calls the existing
  `raiseEscalation` (§75, unchanged, no new permission) whenever the
  job's `correlationId` resolves to a real `Goal` — exactly the
  `plannedTask.execute` (goal-delegated) case. Deliberately does not
  cover `codingAssignment.execute` jobs (`correlationId` is a
  `WorkItem` id, not a goal — `Escalation` requires a real `goalId`) —
  a real, named gap, not silent; the `CodingRun`'s own terminal status
  already surfaces there instead (§80's Workforce/QA activity panels).
  "Policy-driven replanning" beyond this is deliberately not built —
  the plan's other three triggers (employee/skill unavailable, budget
  exhausted) already raise a human-resolved `Escalation` at *planning*
  time (Milestone 14); an autonomous system-driven re-plan would be
  the first place in this codebase where consequential work gets
  re-assigned with no human checkpoint, which this codebase's whole
  approach argues against by default (§22).
- **Queue wiring, still a local no-op by design**: `enqueueAgentJobForContext`
  gained an optional `queue?: QueueProvider` dependency and calls
  `queue.enqueue(...)` once, right after the job is durably persisted.
  No separate "outbox" record was built — the job document already is
  the outbox record, since persistence always completes before the
  queue call, and the existing poll-based `listEligibleForLease` scan
  finds a `QUEUED` job regardless of whether any push was ever
  delivered. `CloudTasksQueueProvider.enqueue` gained a deterministic
  task name derived from the job id and treats `ALREADY_EXISTS` as
  successful idempotent delivery. `InProcessQueueProvider` (this
  environment) stays an intentional no-op — no separate worker process
  exists here to wake.
- **OIDC verification, real code, unverified live**: `packages/events`
  gained `verifyCloudTasksOidcToken` (`google-auth-library`'s
  `OAuth2Client`, added as an explicit dependency — the same
  correctness fix Milestone 20 already made once for
  `@pulseos/integrations-coding-runtime`). The worker route
  (`POST /api/workers/agent-jobs`) requires it whenever
  `CLOUD_TASKS_SERVICE_ACCOUNT_EMAIL` is configured; unset (this
  environment, any local run) falls back to the original shared-secret
  `timingSafeEqual` check — a distinct code path, not a weaker default
  silently applied in production.
- **External-write idempotency**: `GitHubAppService.createPullRequest`
  now recognizes GitHub's own real "pull request already exists"
  conflict (a 422) and re-throws it in the same shape
  `MockGitHubService` already used, so `coding-run-executor.ts` can
  treat it as idempotent success (look the PR back up via
  `listPullRequests`, keyed by branch) instead of retrying a job whose
  real-world action already happened into a dead letter.
  `executeJiraAction`'s `jira.createIssue` case now checks for an
  existing `JiraIssueSnapshot` for the target work item *before*
  calling `createIssue` — closing the crash window between a
  successful Jira write and `Approval.executedAt` being durably
  recorded (the pre-existing `executedAt` guard only protects *after*
  that write lands).
- Tests: `agent-job-runtime.test.ts` gained 3 (goal-scoped
  dead-letter escalation, no escalation for a non-goal correlationId,
  paused-employee leasing block, 20-way concurrent-leasing race — 4
  new, one folded into the existing dead-letter test as an added
  assertion), `agent-job-service.test.ts` (new file, 3 — atomic
  enqueue race, queue wake-up called once, queue optional),
  `verify-cloud-tasks-oidc.test.ts` (new, 5 — valid, library-rejected,
  wrong service account, unverified email, empty payload),
  `cloud-tasks-queue-provider.test.ts` (new, 4 — deterministic naming,
  same name on retry, `ALREADY_EXISTS` treated as success, a real
  failure still throws), `coding-run-executor-pr-idempotency.test.ts`
  (new, 1 — the GitHub recovery path, `getGitHubService` mocked since
  the real in-memory mock adapter is constructed fresh per call and so
  cannot itself simulate a real GitHub API's cross-call memory),
  `write-orchestrator.test.ts` (1 new — the Jira crash-window case).
  17 new tests (520 total, up from 503).
- Full-repo `lint`/`typecheck`/`test`/`build` all pass.

Not yet done for Milestone 21:

- Meeting/document upload idempotency (gap #11, still open) — lower
  risk than the external-write case above since nothing in this
  codebase auto-retries those uploads today; a real, scoped follow-up.
- The 72-hour staging soak, a live OIDC round-trip against a real
  Cloud Tasks push, and a 20-way concurrency test against a *real*
  Firestore emulator (this one ran against `InMemoryAgentJobRepository`
  instead, a real but different proof — see §82) — all
  infrastructure-bound (no Java runtime, no GCP credentials).
- Full policy-driven replanning for all four triggers — reasoned
  through above; only the fourth (dead-letter) was added this pass.
- `docs/PRODUCTION_READINESS.md` has not been updated for this
  milestone yet — it still reflects the 13-20 arc's state.

## Do Not Touch

- Production deployment (Milestone 12) — requires explicit human
  authorization; nothing in this session attempted it.
- Autonomous merge/deployment (Milestone 16+) — `production.
  mergePullRequest`/`production.deploy` stay `FORBIDDEN` in the Action
  Policy Engine, unchanged since Milestone 5; nothing in this session
  attempted to add a path around that.
- `changeWorkItemStatus` (Milestone 17) — deliberately left unmodified;
  the new QA-verdict logic lives in the route handler instead. Do not
  "clean this up" by moving it into the shared service without checking
  all 13 dependent files first.
- Sending anything via Slack/Confluence/Teams/Loom/Outlook/Gmail
  (Milestone 18+) — every connector built or planned in this arc is
  read-only; there is no draft-and-approve reply flow to "finish," and
  none should be added without a fresh AGENT_PROTOCOL.md review (§79's
  own "Explicitly out of scope": "Autonomous email/chat sending").
- `AgentServiceDeps` (Milestone 19) — deliberately left unmodified for
  the same reason as `changeWorkItemStatus` above; `listAgentActivity`
  has its own standalone deps type instead. Do not fold agent-activity
  reads into the shared type without checking every lifecycle call site
  first.
- `AgentJobRuntimeDeps`/`OrganizationBudgetServiceDeps` (Milestone 20)
  — the budget check is its own standalone deps type
  (`organizationBudgets`, `clock`, `ids`), not folded into a wider
  shared type; `AgentJobRuntimeDeps` did need a new required field
  (`organizationBudgets`) since the check lives inside
  `runWorkerOnce` itself, so both call sites that build that deps
  object were updated deliberately, not incidentally — check both
  again if this type changes further.
- Production deployment, autonomous merge/deploy, and Slack/Confluence/
  Teams/Loom/Outlook/Gmail sending (see the three items above) remain
  untouched by Milestone 20 as well — this milestone added governance
  *around* the existing write surface, not a new write capability.
- `AgentJobRepository`'s port interface (Milestone 21) — gained
  `createIfAbsentByIdempotencyKey`/`tryLease`; both real implementations
  (`InMemoryAgentJobRepository`, `FirestoreAgentJobRepository`) were
  updated deliberately. Any future third implementation must provide
  both with the same atomicity guarantee described in their doc
  comments — a partial implementation (e.g. delegating `tryLease` back
  to a plain read-then-write) would silently reopen the exact race
  this milestone closed.
- `runWorkerOnce`'s leasing shape (Milestone 21) — the peek
  (`listEligibleForLease`) still happens first, for the budget/pause
  checks to run cheaply before ever taking a lease; only the final
  lease write moved to the atomic `tryLease` call. Do not "simplify"
  this back to a single call without keeping that ordering — the peek
  is allowed to be stale (checked again inside `tryLease`), but the
  cheap-checks-before-lease shape is deliberate, not incidental.
- Milestone 21 added no new permission and no new write capability —
  every fix this milestone made closes a *reliability* gap in an
  already-existing, already-approved write path (job leasing, job
  creation, PR creation, Jira issue creation), never a new one.

## Next

The 13-20 AI-workforce arc is complete. Milestone 21 (Production Agent
Runtime Closure) is also complete — see its own "Implement Now"
write-up above and architecture §82 for the real scope and cuts.
Milestone 22 (Runtime Truth, Cost and Operational Proof) is next in
the new 21-26 arc
(`docs/milestones/PulseOS_10_of_10_Execution_Plan.md`): wiring
`FallbackAIModelProvider` into the real production composition root,
real per-call usage/cost accounting (the `generateStructured`
token-usage gap this codebase has carried since Milestone 12),
structured observability (correlation chain, metrics, traces), and
real-model evaluation datasets beyond the deterministic policy tests
Milestone 20 already built. Separately, still open: Milestone 12's
full §58 E2E/CI-automation confirmation; a route-level
tenant-isolation suite for Milestones 13-21's routes; a jsdom/React
Testing Library harness for real component/accessibility tests
(Milestone 19's own named gap); CI validation against `dev` rather
than only `main`; and Milestone 21's own two named gaps (meeting/
document upload idempotency, full policy-driven replanning).

---

## Known gaps carried forward

These are real and should be closed before any deployment:

1. **`dev` has not been validated by CI in the cloud.** CI itself has run
   and passed — lint, typecheck, test, build, `docker build` — but only
   against `main` (triggers: push to `main`, pull requests, manual
   dispatch; not push to `dev`). Docker is still not installed on this
   development machine, so CI's build remains the only real evidence a
   Docker image builds at all.
2. **Firestore integration tests have never executed** — they require a Java
   runtime for the emulator, which is not installed. They skip loudly. Every
   Firestore repository is therefore unverified against a real Firestore —
   including the ones added across Milestones 5-14. No milestone has ever
   been driven by a signed-in user in a real browser session for the same
   reason.
3. **Invitations are not emailed.** The acceptance link is returned in the API
   response instead. Deliberately visible, not silent.
4. **Rate limiting covers AI-triggered actions and core writes only**
   (§52, Milestone 12) — work items, projects, invitations, ask-AI, QA
   report/suggest, Jira propose, document/meeting upload, approval
   decisions. The rest of the write surface (members, integrations connect/
   disconnect, demo-seed, etc.) still has none. Audit logging is real as of
   Milestone 5.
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
10. **`generateStructured` does not report token usage** (Milestone 12
    finding). Only `AIModelProvider.generateText` returns `inputTokens`/
    `outputTokens`; the four `generateStructured` call sites (QA proposal +
    scenarios, the document/meeting extraction workers, the AI
    proposal tool) get no usage data back from the provider at all, so
    those `AgentRun`s — and `getUsageSummary`'s totals — undercount tokens.
    A real, scoped, ~4-file fix; not done this session to avoid a refactor
    under time pressure.
11. **Synchronous document/meeting upload processing has no idempotency
    key** (Milestone 12 finding, §52 retry/idempotency review). A
    client-side retry of `POST .../documents` or `POST .../meetings` could
    create a duplicate `DocumentExtraction`/proposal set. Lower risk today
    — nothing auto-retries this call, unlike the deliveryId-keyed GitHub
    webhook — but real if this ever moves to an at-least-once worker queue.
12. **The Cloud Tasks worker webhook uses shared-secret bearer auth, not
    full OIDC verification** (Milestone 15, `POST
    /api/workers/agent-jobs`). A real, simpler alternative — checked with
    `timingSafeEqual`, documented in the route's own comment — but it
    does not verify the request actually came from Cloud Tasks the way
    validating the signed OIDC token's audience/issuer would. Acceptable
    given `CloudTasksQueueProvider` itself is unverified live (no GCP
    credentials here); worth revisiting before a real deployment.
13. **`CloudTasksQueueProvider` is unverified live**, same category as
    every other real adapter (gap #5) — `InProcessQueueProvider` is what
    actually runs here, and only within a single process (a restart
    loses anything still `QUEUED` there; the durable-runtime guarantees
    Milestone 15 built are only as real as the queue behind them).
14. **The Developer Agent's isolation is process-level, not container/VM-
    level** (Milestone 16, §77's own "Isolation" section spells out
    exactly what's real: filesystem/process/command-allowlist/environment/
    timeout/output-redaction, and what isn't: no gVisor/Firecracker/Docker
    namespacing). No container runtime is available in this environment
    to build or verify one — same class of gap as "no Java runtime," "no
    GCP credentials." A real production deployment should add this layer
    before running the coding runtime against untrusted or
    lower-trust-than-today assignments.
15. **`GitHubAppService.createPullRequest`/`exchangeForInstallationToken`'s
    scoped-token minting are unverified live** (Milestone 16), same
    category as every real GitHub adapter call since Milestone 7 — no
    GitHub App is configured here, so `MockGitHubService` and the local
    git remote stand-in are what actually run.
16. **`WorkRelation`s are only written incrementally at two new write
    paths** (`TestRun`/`Outcome`); everything else the graph knows about
    comes from backfill, called on demand rather than eagerly at every
    existing write (Milestone 17, §78's own "Explicitly not done" —
    `WorkServiceDeps`'s 13-file blast radius is the reason, spelled out
    in full there). A stale answer is possible between a real write and
    the next backfill call — real, bounded, not silent.
17. **No `Message`, `Build`, `Deployment`, or `Incident` node exists**
    (Milestone 17) — no communication connector, CI integration,
    deployment tracker, or incident-management tool exists anywhere in
    this codebase to source them from. The relation vocabulary reserves
    `BLOCKS`/`DEPLOYED_AS`/`CAUSED` for when one does; Milestone 18 is
    the first candidate (a real `Message` source).
18. **Traversal has no pagination or cycle-detection beyond
    already-visited-node tracking** (Milestone 17) — fine at this scale
    (a handful of edges per node, `maxDepth` capped at 5), untested
    against a large organization's full graph.
19. **No per-external-user source-ACL enforcement for `KnowledgeItem`**
    (Milestone 18) — an honest, documented limitation (§79's own
    section), not a silent one. Reads are organization-level
    (`knowledge.read`), the same granularity as everything else in this
    codebase; a Confluence page visible to only three people in
    Confluence is visible to every org member with `knowledge.read` once
    ingested. Fixing this for real needs either a per-external-user
    identity mapping or a per-project read gate — neither exists
    anywhere in this codebase today, for any entity.
20. **`ConfluenceCloudService`/`SlackApiService` are unverified live**
    (Milestone 18), same category as every real adapter since Milestone
    6 — no Confluence site or Slack app is configured here, so
    `MockConfluenceService`/`MockSlackService` are what actually run.
21. **The Slack webhook route acknowledges events but doesn't act on
    them yet** (Milestone 18) — `syncKnowledgeScope` stays
    on-demand-only; wiring push events (or a recurring scheduled sync)
    needs a scheduler this environment has no more access to than Cloud
    Tasks itself (§76's own gap, same root cause).
22. **A prior session's full-repo `npm run typecheck` run did not
    surface (or wasn't read carefully enough to catch) a real error in
    `mock-github-service.test.ts`** — found and fixed while verifying
    Milestone 18 (see that milestone's own write-up above). The
    workspace-level typecheck script can print a nested workspace's
    failure and still report exit code 0 overall; grepping full output
    for `error TS`/`npm error` is now the standard for this session's
    own verification, not just reading the exit code.
23. **No jsdom/React Testing Library harness exists for `apps/web`**
    (Milestone 19) — every UI-adjacent test this session has written is
    either a pure-function unit test (status-vocabulary mapping, Inbox
    merge logic) or an application-layer authorization test; nothing
    renders a React component or drives a browser. Real component,
    end-to-end, and accessibility tests — all explicitly required by
    Milestone 19's own "Tests required" section — are not implemented.
    Same class of limitation as gap #2 ("no signed-in browser session"),
    named separately because it's specifically about test *infrastructure*
    (a real, achievable addition — `jsdom` + `@testing-library/react` as
    devDependencies, a per-file `// @vitest-environment jsdom` pragma —
    not blocked by anything this environment lacks, just not done yet).
24. **`OrganizationBudget` is request-count only, not cost-based**
    (Milestone 20) — blocked on gap #10 (`generateStructured` reports
    no token usage), so a real per-run dollar cost can't be computed
    for most AI calls today. A single per-organization cap, not the
    full multi-level (org → team → employee → goal) hierarchy some
    milestone specs describe.
25. **No metrics/tracing backend exists** (Milestone 20) — same "don't
    invent an unscaffolded integration" reasoning as gap #6
    (transcription): no vendor is named anywhere in the architecture
    doc or `.env.example`. `AuditLogEntry` (§24) and the new runbooks
    (`docs/runbooks/`) are the real observability surface today, not a
    Prometheus/OpenTelemetry/Cloud-Monitoring-style stack.
26. **The five new runbooks (Milestone 20) have not been rehearsed
    against a live incident** in this environment — a tabletop
    read-through of real entities and mechanisms, not a drill.
27. **No dedicated route-level tenant-isolation suite for Milestone
    20's two new routes** (`.../budget`, `.../goals/[goalId]/trace`) —
    same gap noted for Milestones 13-19.
28. **The atomic-leasing/idempotent-enqueue concurrency proof (Milestone
    21) ran against `InMemoryAgentJobRepository`, not a real Firestore
    emulator** — a genuinely real proof (Node's event loop only
    interleaves at `await` boundaries, so a no-`await` critical section
    provably cannot race, the same reason the *old* code provably
    could), but not the "20 racing lease attempts" against real
    Firestore the milestone's own acceptance criteria describe. Blocked
    on gap #2 (no Java runtime for the emulator).
29. **No live OIDC round-trip against a real Cloud Tasks push exists**
    (Milestone 21) — `verifyCloudTasksOidcToken` is real code, tested
    against a mocked `google-auth-library`, but has never verified an
    actual Google-signed token, since no GCP credentials are configured
    here (same category as gap #13, `CloudTasksQueueProvider` itself).
30. **Dead-letter escalation covers goal-delegated jobs only**
    (Milestone 21, §82's own reasoning) — a dead-lettered
    `codingAssignment.execute` job (correlated to a `WorkItem`, not a
    `Goal`) surfaces via the `CodingRun`'s own terminal status, not a
    formal `Escalation`. Closing this needs a real schema decision
    (a `WorkItem`-scoped escalation shape, or relaxing
    `Escalation.goalId`), not a safe incidental change.
31. **Meeting/document upload idempotency remains open** (gap #11,
    reconfirmed unchanged by Milestone 21) — lower risk than the
    external-write idempotency Milestone 21 did close (Jira/GitHub),
    since nothing in this codebase auto-retries those two upload
    routes today.

Milestones 1 and 2 changed authentication, authorization and multi-tenancy;
Milestone 6 added OAuth and a real external write path; Milestone 7 added a
second OAuth/App-auth flow and a public webhook endpoint; Milestone 11 added
`meeting.upload` to the `QA` role; Milestone 12 fixed a real CSRF hole in
the existing Jira/GitHub OAuth flows; Milestone 13 added `agent.read`/
`agent.manage`, Milestone 14 added `goal.read`/`goal.manage`, Milestone 15
added a new public route (`POST /api/workers/agent-jobs`) to the
permission/attack surface, Milestone 16 gave `GitHubService` its first
real write capability (`createPullRequest`) plus real credential minting
(`exchangeForInstallationToken` scoping, `revokeInstallationToken`), and
Milestone 18 added `knowledge.read`/`knowledge.manage` plus a second
public webhook endpoint (`POST /api/webhooks/slack`) — all required human
approval before merge (AGENT_PROTOCOL.md, architecture §68), and all were
given this session. Milestone 20 added no new permission — `traceGoal`
reuses `goal.read`, the budget endpoints reuse `organization.read`/
`organization.manage` — and its rate-limit changes only add enforcement
to two already-existing routes (`POST /api/auth/session`, `POST
/api/webhooks/github`), not a new attack surface. Milestone 21 added no
new permission either — every write path it touched already existed and
was already approved; the one auth-relevant change is the worker route
(`POST /api/workers/agent-jobs`) gaining a second, stronger verification
path (real OIDC) alongside its original shared-secret check, selected by
whether `CLOUD_TASKS_SERVICE_ACCOUNT_EMAIL` is configured — not a new
route, not a weaker one. Milestone 12's security work overall is itself
the security gate the milestone file describes, and should get a final
human look before being treated as fully closed out.
