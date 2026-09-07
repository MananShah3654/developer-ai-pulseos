# PulseOS

**Agentic AI company execution platform** — connects work, people, meetings, documents, Jira, GitHub, and QA into one role-aware system, with every AI-proposed action gated behind human approval before it touches anything real.

[![Milestones](https://img.shields.io/badge/milestones-0--11%2C%2013--21%20complete-22c55e)](#where-that-plan-stands)
[![Tests](https://img.shields.io/badge/tests-520%20passing-22c55e)](#verified-by-tests)
[![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=next.js&logoColor=white)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Firebase](https://img.shields.io/badge/Firebase-Auth%20%2B%20Firestore-FFCA28?logo=firebase&logoColor=white)](https://firebase.google.com)
[![License](https://img.shields.io/badge/license-proprietary-64748b)](#)

---

### Contents

- [What we set out to achieve](#what-we-set-out-to-achieve)
  - [The one flow that defines success](#the-one-flow-that-defines-success)
  - [The rules we decided not to break](#the-rules-we-decided-not-to-break)
- [Where that plan stands](#where-that-plan-stands)
  - [What works today](#what-works-today)
  - [Verified by tests](#verified-by-tests)
- [Requirements](#requirements)
- [Getting started](#getting-started)
- [Scripts](#scripts)
- [Layout](#layout)
- [Stack](#stack)
- [Local Firebase](#local-firebase)
- [Docker](#docker)
- [Environment variables](#environment-variables)
- [Known gaps](#known-gaps)
- [Documentation](#documentation)
- [Contributing rules](#contributing-rules)

---

## Status

**Milestones 0–11, 13–21 complete, Milestone 12 (Production Hardening) in progress.** Sign up, create an org, create projects and work items, move them through a server-enforced workflow. Owner/Manager get a Command Center with deterministic risk, real GitHub delivery signals, commitment risk, and an AI narration layer that only explains real facts. Developer gets a Focus Cockpit with an explainable ranking; QA gets a workspace with five status-based views and requirement/evidence/PR context per task. Ask the AI a grounded question, or upload a document or a meeting recording — either produces evidence-linked proposals a manager approves before anything real is created, the same approval path Jira writes, GitHub correlation, and QA bug reports all use. The platform's core demo scenario — meeting → bug proposal → approval → Jira issue → developer's #1 focus — runs end to end as one test.

Milestones 13-20 layer a governed **AI workforce** on top of that MVP: agent/skill definitions, goal delegation, a durable execution runtime, a sandboxed coding agent, a work-provenance graph, knowledge/communication connectors, a full workforce UI, and production governance (a 42-scenario evaluation harness wired into CI, per-organization budgets, expanded rate limiting, operational runbooks). See the milestone table and [What works today](#what-works-today) below for the full, per-milestone technical breakdown.

Milestone 21 opens a new, separate arc — [`docs/milestones/PulseOS_10_of_10_Execution_Plan.md`](docs/milestones/PulseOS_10_of_10_Execution_Plan.md) (Milestones 21-26) — aimed at production-grade agent reliability, a calmer one-surface product experience, a distinctive visual identity, and real YC evidence. Milestone 21 (Production Agent Runtime Closure) closes real concurrency, delivery, and idempotency gaps in the durable runtime first: atomic job leasing and enqueue (closing two genuine race conditions), a paused AI employee's queued work actually stops, a dead-lettered goal-delegated job raises a real escalation, Cloud Tasks OIDC verification alongside the existing shared-secret path, and both GitHub PR creation and Jira issue creation now recover from a crash between a successful write and recording it — instead of retrying an already-succeeded action into a dead letter.

No real Jira, GitHub App, Anthropic, or transcription credentials are configured in this environment, so labelled mock adapters run in their place — real code behind each (transcription is the one exception: no vendor was ever named to build a real adapter for). No Java runtime is installed here either, so no milestone has ever run against the Firebase emulators or been clicked through by a signed-in user in a browser. See [Known gaps](#known-gaps), [docs/CURRENT_TASK.md](docs/CURRENT_TASK.md), and [docs/PRODUCTION_READINESS.md](docs/PRODUCTION_READINESS.md) for the complete, current picture.

<details>
<summary><strong>Full milestone-rollout narrative (long — click to expand)</strong></summary>

Milestone 12 so far: a full §52 security-checklist walk (with evidence,
not just assertions) found and fixed two real gaps — an OAuth "connect"
CSRF hole and an unvalidated sign-in redirect target — plus added rate
limiting (previously entirely absent) and compile-time `server-only`
guards on `@pulseos/auth`/`@pulseos/database`, a usage-tracking summary
(§54), and a retry/idempotency review of every webhook and event
consumer. Still open: full E2E automation in CI, and Cloud Run deploy
verification (blocked here — no GCP credentials, and deployment requires
explicit human authorization regardless).

Milestones 13-20 are a second arc beyond the original 12-milestone MVP
plan: a governed AI workforce (agent/skill definitions, goal delegation, a
durable execution runtime, a sandboxed coding agent, a work-provenance
graph, more knowledge/communication connectors, a full workforce UI, and
production governance) — see the milestone table below. Milestone 13 (AI
Workforce Foundation): `AgentDefinition`/`SkillDefinition` with a Draft →
Testing → Active → Paused → Retired lifecycle, activation validation (an
actor can never grant an employee a permission they do not hold
themselves), seven seed role templates, and a minimal admin view at
`/org/[slug]/workforce`. Milestone 14 (AI COO Goal Planning): a manager
describes a goal, PulseOS proposes a dependency-aware `TaskPlan` grounded
in real related work, matches tasks to `ACTIVE` employees deterministically,
and — only once a human approves the whole plan — creates real internal
`WorkItem`s; a goal can never close just because its tasks report done,
only once every verification criterion is explicitly satisfied. Milestone
15 (Durable Agent Runtime) closes that gap: an approved, AI-assigned
`PlannedTask` now actually runs — outside the HTTP request that approved
it, surviving a worker restart by construction (the runtime keeps no
state of its own, only what's persisted), pausing for approval and
resuming exactly once, retrying a transient failure with backoff, and
producing one audited result with no duplication. The first
AI-workforce milestone with a real out-of-process dependency (a task
queue) this environment can't verify live — same treatment as every
other real adapter here: a genuine local implementation plus an
unverified-live Cloud Tasks one. Milestone 16 (Coding Agent Execution)
puts a Developer Agent behind that runtime: given an approved work item,
it drafts a small grounded code change, provisions an isolated
workspace, applies and validates it with real `git`/`npm` subprocesses
(a strict command allowlist, a stripped environment, secret redaction —
real process-level isolation, though not the container/VM sandbox a
production deployment would add), pushes a real branch, and — only
after a human approves — opens the pull request. Merging and deployment
stay outside the Action Policy Engine's allowed set, unchanged since
Milestone 5. Milestone 17 (Unified Work Graph) connects everything the
platform already produces into one traversable provenance graph: from a
work item, walk backward to the meeting decision and requirement that
created it, and forward to who (or which AI employee) it's assigned to,
the PR/coding run implementing it, the QA verdict verifying it, and the
business outcome it delivered — every edge carrying its own source and
confidence, never presented as a confirmed fact when it's really a
heuristic. Milestone 18 (Knowledge & Communication Connectors) feeds the
graph its first external, non-code evidence: Confluence (the first
knowledge connector) and Slack (the first communication connector) —
both read-only, both scoped to one connected space/channel at a time,
never a whole tenant. A Confluence page or Slack message mentioning a
linked Jira issue key becomes a real `MENTIONS` edge back to the work
item it references. Teams/Loom/Outlook/Gmail share the same
abstraction, not built yet. Milestone 19 (AI Workforce Workspace) is
the first UI-focused milestone in this arc after five backend-first
ones (15-18) — mostly wiring already-real state onto screens: an AI
employee's current durable runs and coding runs on its profile, a
working "Resolve" action on AI COO escalations, plan task dependencies
and cost, live coding-run status next to QA's requirement/evidence
view, and a Universal Work Inbox that unifies WorkItems needing action,
pending approvals, and open escalations (Jira/GitHub/QA/meetings are
already deduplicated into `WorkItem` upstream, so the Inbox doesn't
re-fetch and re-deduplicate them a second time). Milestone 20
(Evaluation, Observability, Budgets, Production Governance) closes
the 13-20 arc: a real 42-scenario evaluation dataset running as
ordinary vitest tests already wired into CI, a per-organization
request-count budget that actually stops `runWorkerOnce` from
leasing an over-budget job, `AUTH`/`WEBHOOK` rate-limit coverage for
sign-in and both public webhooks, a `FallbackAIModelProvider` so a
primary model outage degrades instead of failing every AI call,
`traceGoal` for one grounded end-to-end view of everything a goal
produced, five operational runbooks grounded in this codebase's real
entities, and `docs/PRODUCTION_READINESS.md` — a synthesis of actual
verification evidence, not a hand-checked box list. See
[docs/CURRENT_TASK.md](docs/CURRENT_TASK.md) and
[docs/PRODUCTION_READINESS.md](docs/PRODUCTION_READINESS.md) for the
complete picture, including what's still genuinely open.

Milestone 21 (Production Agent Runtime Closure) opens a new, separate
arc beyond the 13-20 AI-workforce one — the first of Milestones 21-26
in [`docs/milestones/PulseOS_10_of_10_Execution_Plan.md`](docs/milestones/PulseOS_10_of_10_Execution_Plan.md).
It closes real concurrency, delivery, and idempotency gaps the durable
runtime always had: atomic job leasing and atomic idempotent enqueue
(both were previously a peek-then-separately-write, a real race two
concurrent workers could actually hit), a paused AI employee's
already-queued job now actually stops, a goal-delegated job that
exhausts every retry raises a real escalation instead of failing
silently, Cloud Tasks pushes can now be verified with real OIDC
alongside the existing shared-secret path, and both GitHub PR creation
and Jira issue creation now recognize their own prior success after a
crash instead of retrying it into a dead letter. See
[docs/CURRENT_TASK.md](docs/CURRENT_TASK.md) for what's still
infrastructure-bound (a live OIDC round-trip, a 72-hour soak) versus
genuinely closed.

</details>

## What we set out to achieve

PulseOS is not another Jira clone and not a chat-only assistant. It is an
**AI execution layer for a company** — the layer that sits above the tools a
team already uses and keeps four questions continuously answered:

> **What happened? · Why does it matter? · What should happen next? · Who needs to act?**

The north star is not the number of AI features (architecture §72). It is:

> **How quickly can a person understand what matters and cause the correct
> work to happen?**

Each role gets the same platform pointed at a different question — Owner
_"what needs me?"_, Manager _"what is at risk and how do I recover it?"_,
Product Owner _"what should become product work?"_, Developer _"what should I
do now, and why?"_, QA _"what is ready, what should I verify, what failed?"_

And it has to be usable by someone who can use WhatsApp but does not
understand Jira (§1, §45).

### The one flow that defines success

Breadth is explicitly subordinate to making this single vertical slice work
end to end (§4):

```text
Manager uploads a meeting recording / PDF
      ↓  AI extracts requirements, bugs, tasks, decisions, commitments
      ↓  Existing internal work + Jira searched for duplicates
      ↓  AI proposes work — a human reviews and approves
      ↓  Jira issue created or an existing one updated
      ↓  Developer sees the task, already prioritized and explained
      ↓  GitHub PRs/commits/checks correlate to it automatically
      ↓  QA receives ready-to-test work with its evidence attached
      ↓  Manager's dashboard reflects real progress and risk
      ↓  AI can explain the whole chain, with evidence, on request
```

The value is in the **chain** — evidence → decision → work → code → QA →
outcome — not in any single step of it.

### The rules we decided not to break

These constraints shaped the architecture before any feature did, and the
first three are already enforced in code and tests today:

- **Internal entities are the source of truth.** A Jira issue is one possible
  external projection of a `WorkItem`, never the record itself (§11).
- **Authorization is server-side and permission-based**, never a role
  comparison scattered through the UI — and the AI gets no path around it
  (§9, §47).
- **Tenants are invisible to each other**, including through timing or error
  differences that would let one organization's existence be inferred (§7).
- **AI proposes; humans approve.** An action policy engine (§22) separates
  what an agent may do alone (read, summarize, classify, extract, draft) from
  what needs approval (create/update Jira, reassign people, change priority or
  deadlines, external communication) from what it may never do automatically
  (delete issues or projects, remove users, change permissions, merge to
  production, deploy, expose secrets).
- **Every agent run is auditable** — observe → understand → plan → ask →
  execute → verify → monitor, with the evidence retained (§18, §24).
- **Never fake an integration.** With no credentials, a clearly labeled demo
  adapter — never a mock pretending to be production (§0).

Deliberately **not** in scope for the MVP (§70): Kubernetes, microservice
decomposition, a vector database, Slack/Teams/WhatsApp, a mobile app, CRM or
marketing suites, autonomous deploys, autonomous code merging, and anything
resembling employee surveillance.

## Where that plan stands

Twelve milestones, built one vertical slice at a time. Eleven are done — the
whole vertical slice from §4 works end to end: evidence in (documents,
meetings), work proposed, approved, pushed to Jira, correlated with GitHub,
QA's leg (failed test → evidenced bug proposal → approval → linked bug), and
risk explained from real signals.

| Milestone                                                                                     | Delivers                                            | Status         |
| --------------------------------------------------------------------------------------------- | --------------------------------------------------- | -------------- |
| [0 — Foundation](docs/milestones/milestone-00-foundation.md)                                  | Monorepo, package boundaries, Docker, CI            | ✅ Complete    |
| [1 — Identity & Tenancy](docs/milestones/milestone-01-identity-and-tenancy.md)                | Auth, orgs, invitations, RBAC, isolation            | ✅ Complete    |
| [2 — Core Work System](docs/milestones/milestone-02-core-work-system.md)                      | Projects, work items, enforced transitions          | ✅ Complete    |
| [3 — Owner Command Center](docs/milestones/milestone-03-admin-owner-command-center.md)        | Risk/blockers/decisions view — deterministic, no AI | ✅ Complete    |
| [4 — Developer Focus Cockpit](docs/milestones/milestone-04-developer-focus-cockpit.md)        | "What do I do now, and why"                         | ✅ Complete    |
| [5 — AI Foundation](docs/milestones/milestone-05-ai-foundation.md)                            | Model abstraction, agent contract, policy, audit    | ✅ Complete    |
| [6 — Jira](docs/milestones/milestone-06-jira.md)                                              | Two-way sync, duplicate detection, real approvals   | ✅ Complete    |
| [7 — GitHub](docs/milestones/milestone-07-github.md)                                          | Webhooks, PR/commit ↔ work-item correlation         | ✅ Complete    |
| [8 — Document Upload](docs/milestones/milestone-08-document-upload.md)                        | PDF → evidence-linked proposals                     | ✅ Complete    |
| [9 — Meeting Intelligence](docs/milestones/milestone-09-meeting-intelligence.md)              | Recordings → decisions, commitments, work           | ✅ Complete    |
| [10 — Risk & Focus Intelligence](docs/milestones/milestone-10-risk-and-focus-intelligence.md) | Real signals feed risk; AI explains, never invents  | ✅ Complete    |
| [11 — QA](docs/milestones/milestone-11-qa.md)                                                 | QA workspace, failed test → evidenced bug           | ✅ Complete    |
| [12 — Production Hardening](docs/milestones/milestone-12-production-hardening.md)             | Observability, cost controls, security pass         | 🚧 In progress |
| [13 — AI Workforce Foundation](docs/milestones/milestone-13-ai-workforce-foundation.md)       | Governed AgentDefinition/SkillDefinition, lifecycle | ✅ Complete    |
| [14 — AI COO Goal Planning](docs/milestones/milestone-14-ai-coo-lanning-delegation.md)        | Goal → grounded plan → approved delegation          | ✅ Complete    |
| [15 — Durable Agent Runtime](docs/milestones/milestone-15-durable-agent-runtime.md)           | Queue/worker execution, checkpoints, retries        | ✅ Complete    |
| [16 — Coding Agent Execution](docs/milestones/milestone-16-coding-agent-execution.md)         | Sandboxed Developer Agent → PR proposal             | ✅ Complete    |
| [17 — Unified Work Graph](docs/milestones/milestone-17-unified-work-graph.md)                 | Decision → work → code → QA → outcome provenance    | ✅ Complete    |
| [18 — Knowledge & Comms Connectors](docs/milestones/milestone-18-knowledge-communication-connectors.md) | Confluence/Slack/Teams/Loom/Outlook/Gmail  | ✅ Complete    |
| [19 — AI Workforce Workspace](docs/milestones/milestone-19-ai-workforce-workspace.md)         | Full Hire/AI COO/assignment UX                      | ✅ Complete    |
| [20 — Evaluation & Governance](docs/milestones/milestone-20-evaluation-production-governance.md) | Observability, evals, budgets, production readiness | ✅ Complete    |
| [21 — Production Agent Runtime Closure](docs/milestones/PulseOS_10_of_10_Execution_Plan.md) | Atomic leasing/enqueue, pause, dead-letter escalation, OIDC, write idempotency | ✅ Complete    |

The full §4 chain — evidence → decision → work → code → QA → outcome — runs
end to end for the human-driven MVP (Milestones 0-11). Milestones 12-20 are a
second arc layered on top: hardening the MVP, then building a governed AI
workforce (agent/skill definitions → goal planning and delegation → a durable
runtime to execute on → an actual coding agent → a provenance graph tying it
all together → more knowledge sources → the full workforce UI → production
governance). Each milestone depends on the ones before it; they are being
built one at a time, not all at once (architecture §73).

Current state and carried-forward gaps are tracked in
[docs/CURRENT_TASK.md](docs/CURRENT_TASK.md).

### What works today

Twelve MVP milestones (0-11 complete, 12 in progress), eight AI-workforce milestones (13-20, all complete), and the first milestone of a new 21-26 arc (21, complete) — expand any milestone below for the full technical write-up.

<details>
<summary><strong>Identity and tenancy (Milestone 1 — complete)</strong></summary>

- Email/password and Google sign-in through Firebase.
- The browser's Firebase ID token is exchanged **once** for an httpOnly
  session cookie; every later request authenticates from that cookie.
- Organizations, memberships, and invitations. The creator becomes `OWNER`
  atomically with the organization.
- Invitations store only a hash of their token, expire after 7 days, and
  require the accepting account's email to match the invited address.
- Permission-based RBAC — `authorize(ctx, permission, resource?)`, never
  scattered role comparisons. An ESLint rule enforces that mechanically.
- Every "you cannot access this organization" outcome returns an identical
  response, so the API cannot be used to discover which organizations exist.

</details>

<details>
<summary><strong>Core work system (Milestone 2 — complete)</strong></summary>

- `Project`, `ProjectMember`, `WorkItem`, `Requirement`, `Release` as
  first-class internal entities — a Jira issue is one possible external
  projection, never the source of truth.
- Status transitions (`BACKLOG → TODO → IN_PROGRESS → … → DONE`) enforced
  **server-side**. An API client that never renders a page is held to the same
  table, and a rejected transition leaves the item untouched.
- Role-aware navigation and dashboards. Owner/manager roles get an
  organization-wide view; delivery roles get their own work. Both branch on
  permissions, not role names.
- Clearly labeled demo data (`[demo]` prefix), seedable in local development
  only.

</details>

<details>
<summary><strong>Owner Command Center (Milestone 3 — complete)</strong></summary>

- A deterministic risk engine (§40) — due date, status, and blocker age (via
  `updatedAt`) computed into `ON_TRACK` / `AT_RISK` / `ESCALATE` per item,
  rolled up to a project-level signal. No AI; every reason is a real fact.
- Attention Inbox (§39) — `NEEDS_ACTION` / `WAITING` / `FYI`, deduplicated:
  one entry per item, in its single most urgent category.
- Team Pulse (§42) — active items, blockers, and overdue counts per
  assignee. Explicitly never keyboard/mouse/screen tracking.
- `/org/[slug]/command-center`, gated on `work.change_priority` (the same
  permission the Overview page already uses to distinguish oversight from
  focus roles).

</details>

<details>
<summary><strong>Developer Focus Cockpit (Milestone 4 — complete)</strong></summary>

- An explainable priority engine (§41) — `rankWorkItemsForDeveloper` returns
  `WorkRecommendation { workItemId, rank, reasons[] }`, never an opaque
  score. The UI renders the reasons.
- `/org/[slug]/focus`: Current Focus, Ordered Day, Work Memory, and Relevant
  Requirement built from real data; Meeting Evidence, Code Signals,
  PR/Review State, and My AI Teammate are clearly labeled placeholders
  blocked on Milestones 7 and 9.

</details>

<details>
<summary><strong>AI Foundation (Milestone 5 — complete)</strong></summary>

- The Agent Execution Contract (§18) enforced in code, not just prompted:
  `recordAgentStep` refuses an out-of-order or skipped step, so
  OBSERVE→UNDERSTAND→PLAN→AUTHORIZE→POLICY CHECK→APPROVAL IF
  REQUIRED→EXECUTE→VERIFY→AUDIT→FOLLOW UP happens in that order or not at
  all.
- The Action Policy Engine (§22) — `classifyAction` — with the fixed
  AUTO_ALLOWED / REQUIRES_APPROVAL / FORBIDDEN table, wired now so Milestone
  6 plugs into it rather than bolting policy on afterward.
- `AIModelProvider` abstraction with a real `AnthropicProvider` (plain
  `fetch`, no SDK dependency) and a labelled `MockAIModelProvider` that
  invents nothing — it validates a deterministically-built draft against the
  caller's Zod schema rather than faking language understanding. The mock is
  what actually runs here; no `ANTHROPIC_API_KEY` is configured.
- `/org/[slug]/ai` — ask a grounded question ("what's blocked?", "who's
  overloaded?") and get an answer traced to real tool calls, with the full
  `AgentRun` audit trail visible inline.

</details>

<details>
<summary><strong>Jira (Milestone 6 — complete)</strong></summary>

- `JiraService` — search/get/create/update/assign/comment/transition, typed
  methods only; there is no `deleteIssue` method at all, the strongest way to
  keep delete forbidden. A real `JiraCloudService` (OAuth 3LO + REST v3) and
  a labelled `MockJiraService` both implement it; the mock is what actually
  runs here — no registered Atlassian OAuth app in this environment.
- Deterministic duplicate detection (§27) — token-overlap title similarity,
  no vector DB, before every proposed create.
- The write path: `proposeJiraAction` always produces a `PENDING` `Approval`
  — a Jira write never executes from the orchestrator directly. A human
  decides in `/org/[slug]/approvals`; approving executes immediately and is
  idempotent by construction (`Approval.executedAt` is a write-once guard
  checked _before_ the Jira call, not after).
- `/org/[slug]/integrations` — connect Jira (mock or real OAuth) and map
  projects to Jira project keys.

</details>

<details>
<summary><strong>GitHub (Milestone 7 — complete)</strong></summary>

- `GitHubRepository`, `PullRequestSnapshot`, and a `GitHubEvent` entity keyed
  by delivery id — the idempotency guard for webhook redelivery. A real
  `GitHubAppService` (JWT-signed GitHub App auth) and a labelled
  `MockGitHubService` both implement `GitHubService`; the mock is what
  actually runs here — no GitHub App is registered in this environment.
- `verifyGitHubWebhookSignature` — real, fully verified: pure HMAC
  cryptography, no external system to mock.
- `extractJiraKeys` — deterministic correlation (§29) that reads a Jira key
  out of a PR title/branch/commit, no AI involved.
- `POST /api/webhooks/github` — tested at the route level for signature
  rejection and idempotent redelivery (a repeated delivery id is a no-op).

</details>

<details>
<summary><strong>Document Upload (Milestone 8 — complete)</strong></summary>

- `Document`/`DocumentExtraction` entities. A real `GcsObjectStorage` and a
  `LocalDiskObjectStorage` both implement `ObjectStorage`; the local disk
  adapter is what actually runs here.
- Real per-page PDF text extraction via `unpdf` (pure JS — fully verified, no
  external system involved), feeding a deterministic keyword-based extraction
  draft.
- `work.createFromDocument` goes through the same Action Policy
  Engine/Approval path as a Jira write — upload → extract → propose → a human
  approves before any `WorkItem` is created.
- `/org/[slug]/documents` — upload, see extraction status, and the resulting
  proposals.

</details>

<details>
<summary><strong>Meeting Intelligence (Milestone 9 — complete)</strong></summary>

- `Meeting` (segments embedded, same reasoning as `AgentStep`) and
  `Commitment` entities. `TranscriptionProvider` has only one implementation,
  `MockTranscriptionProvider` — no real vendor is named anywhere in the
  architecture doc or `.env.example`, so building a real adapter would be
  inventing an integration nobody asked for.
- `work.createFromMeeting` shares the same approval path as documents and
  Jira. Commitments are recorded directly with no approval step — they are a
  record of what was said, not a write to an external system.
- `/org/[slug]/meetings` — upload a recording, see extracted commitments and
  proposed work.
- The platform's core demo scenario (§4/§58) — meeting → bug proposal →
  approval → Jira issue → developer's #1 focus — passes as one end-to-end
  test composing Milestones 4, 6, and 9.

</details>

<details>
<summary><strong>Risk & Focus Intelligence (Milestone 10 — complete)</strong></summary>

- `computeDeliverySignals` (§30) now consumes real `PullRequestSnapshot` data
  from Milestone 7 to flag `AT_RISK` / `REVIEW_WAITING` /
  `SUGGEST_READY_FOR_QA` / `QA_ASSIGNMENT_NEEDED` / `ESCALATION_NEEDED`.
- `assessCommitmentRisk` consumes real `Commitment` data from Milestone 9.
- `explainDeliverySignals` narrates the deterministic reasons through
  `AIModelProvider.generateText` — it explains facts it was handed, never
  invents beyond them. No new UI surface: this wires into the existing
  Command Center.

</details>

<details>
<summary><strong>QA (Milestone 11 — complete)</strong></summary>

- `markWorkItemTestFailed` transitions `TESTING → FAILED` and increments
  `failedTestCount`, which is what distinguishes "Ready to Test" from
  "Retest" without a separate status.
- `proposeBugFromQaReport` turns a tester's plain-language failure report
  into a structured bug proposal (title, steps to reproduce,
  expected/actual, severity), checks it against internal work items and the
  mapped Jira project (§27), and requests an `Approval` — the same
  propose-then-approve path every other write in this system uses.
  `suggestTestScenarios` is the read-only counterpart: AI drafts scenarios
  from a task's requirement and acceptance criteria, QA stays the
  decision-maker on what to run and whether it passes.
- `/org/[slug]/qa` — five views (Ready to Test, Testing, Failed, Retest,
  Release Ready) computed from status and `failedTestCount`; a task view
  with requirement, acceptance criteria, evidence, and linked PR/commit
  context; AI-suggested tests; and the report-a-failure form, with an
  optional screenshot uploaded through the same MIME/size validation as
  Milestone 8.
- Carries one authorization-matrix change, reviewed and accepted this
  session: `QA` gains `meeting.upload` (reused, not a new permission — the
  same "evidence upload" category `document-service.ts` already reasons
  from) so a tester can attach a screenshot.

</details>

<details>
<summary><strong>Production Hardening (Milestone 12 — in progress)</strong></summary>

- A full §52 security-checklist walk (evidence-based, file:line citations,
  not assertions) found two real vulnerabilities, both fixed and tested:
  an OAuth "connect" CSRF hole (`state` was just the org slug — see
  [docs/security.md](docs/security.md#oauth-connect-csrf-protection)) and
  an open redirect on `/sign-in?next=`.
- Rate limiting (§52) — previously entirely absent. A fixed-window
  `RateLimiter` (`@pulseos/database`), Firestore-backed for real
  cross-instance correctness and in-memory for local dev/tests, applied to
  every AI-triggered external action and the core write endpoints.
- Compile-time `server-only` guards on `@pulseos/auth` and
  `@pulseos/database` — an accidental client import now fails the build
  instead of relying on the Admin SDK's Node built-ins failing incidentally.
- Usage tracking (§54) — `getUsageSummary` aggregates AI requests, tokens,
  tool calls, meeting minutes, documents, and storage bytes per
  organization from data already recorded, no billing implementation, no
  new persisted entity. `GET /api/org/[slug]/usage`.
- Retry/idempotency review across every webhook and event consumer: the
  GitHub webhook is already idempotent (deliveryId-keyed, Milestone 7); no
  Pub/Sub consumer exists yet to review (`workers/event-processing` is
  still an intentional stub, `InProcessEventPublisher` has no redelivery
  semantics); documented one real remaining gap — synchronous
  document/meeting upload processing has no idempotency key, so a
  client-side retry of the same upload could create a duplicate extraction.
- Not yet done: full E2E scenario automation in CI, Cloud Run deploy
  verification (blocked — no GCP credentials here, and deployment requires
  explicit human authorization regardless of environment), and the
  production Secret Manager-backed `SecretStore`.

</details>

<details>
<summary><strong>AI Workforce Foundation (Milestone 13 — complete)</strong></summary>

- `AgentDefinition` — a governed, versioned *configuration record*, not a
  new execution engine. `SkillDefinition` — a reference into the existing,
  fixed `ActionType` vocabulary (§21/§22), not an arbitrary new capability
  a definition can invent. Lifecycle: `DRAFT → TESTING → ACTIVE ⇄ PAUSED`,
  with `RETIRED` terminal (deliberately, unlike `WorkItem`'s reopenable
  `CANCELLED`) — enforced server-side against a fixed transition table,
  the same pattern `WorkItem` already uses.
- Activation validation, checked in order, first failure named exactly:
  every assigned skill exists in the org, every permission is held by the
  activating actor (an admin can never grant an employee a permission they
  do not themselves have), every required connector (the definition's own
  plus every assigned skill's) is connected, and budget values are sane.
  A configuration-validity check, not a capability guarantee.
- Seven seed role templates (Product Owner, Delivery Manager, Developer
  Support, QA, Meeting Analyst, Jira Operations, Release Readiness),
  shipped as static code-owned reference data — never persisted directly,
  never organization-scoped until a user actually creates one. Every
  suggested skill's `actionType`/`approvalPolicy` pair is constructed to
  already match `@pulseos/ai`'s real `classifyAction` table.
- `/org/[slug]/workforce` — a minimal admin view (list, create, inspect,
  assign skills/permissions, move through the lifecycle) — the full
  Hire/AI COO/assignment experience is Milestone 19.
- Two new permissions (`agent.read`, `agent.manage`), granted to
  `OWNER`/`MANAGER`/`PRODUCT_OWNER` (manage) and every internal role
  (read) — `CLIENT` gets neither, same "externally facing" exclusion that
  already keeps it off the member list.
- Explicitly no execution: nothing in this milestone runs an `AgentRun`
  from a definition. That starts at Milestone 14.

</details>

<details>
<summary><strong>AI COO Goal Planning and Delegation (Milestone 14 — complete)</strong></summary>

- `Goal`/`TaskPlan` — three real collections, not eight: `PlannedTask`/
  `TaskDependency`/`AgentAssignment` are embedded on `TaskPlan`,
  `VerificationCriterion` on `Goal`, the same choice already made for
  `AgentStep` on `AgentRun` and `MeetingSegment` on `Meeting`. `Escalation`
  stays real and independent — the one cross-cutting "every open
  escalation across every goal" query embedding couldn't answer.
- `proposeGoalPlan` (`@pulseos/ai`) — the same propose-flow shape as
  every other orchestrator here: gathers related work as evidence, builds
  a deterministic honest-floor draft, refines it through
  `generateStructured`, matches each task to the first `ACTIVE`
  `AgentDefinition` whose skills cover it (deterministic, explainable, no
  match left unassigned rather than forced), runs a duplicate check
  against existing work, and persists a `TaskPlan` that stays `PROPOSED`
  until a human decides it. Re-proposing for the same goal supersedes the
  previous version rather than mutating it.
- Two distinct approval gates: approving the *plan* is what authorizes
  creating one real internal `WorkItem` per task (the human already
  reviewed each task by name — that *is* the approval §22 requires for
  internal work); any consequential *external* action a task eventually
  causes still goes through the existing `Approval`/`classifyAction`
  machinery unchanged, whenever Milestone 15/16 actually executes it. Plan
  approval never pre-authorizes an external write.
- A goal reaches `COMPLETED` only when every `VerificationCriterion` is
  explicitly marked satisfied — never inferred from every task reporting
  `DONE`.
- Two new permissions (`goal.read`, `goal.manage`), same
  manage/read-internal-roles-only split as `agent.read`/`agent.manage`.
- A light `/org/[slug]/goals` view — the milestone's own scope is the
  planning mechanics, not a UI line item; the full AI COO view is
  Milestone 19's.
- Tested against the milestone's own exit-criteria scenario end to end:
  goal → grounded plan → active-employee matching → approval → real
  linked `WorkItem`s → refused-until-satisfied verification → completion,
  plus re-planning, tenant isolation, and permission-boundary cases.

</details>

<details>
<summary><strong>Durable Agent Runtime (Milestone 15 — complete)</strong></summary>

- `AgentJob` — persisted, resumable execution outside an HTTP request.
  Three real collections became one: `ToolInvocation` is folded into
  `agentRunId` (whatever an executor does already produces its own
  `AgentRun` with full step detail — no need to duplicate it), and
  `DeadLetterRecord` is just a terminal `AgentJob` status
  (`DEAD_LETTERED`), the same "don't multiply collections for what's
  already one entity's lifecycle" reasoning Milestone 14 used for
  `PlannedTask`/`TaskDependency`.
- `QueueProvider` (`@pulseos/events`) — `CloudTasksQueueProvider` (real
  code, unverified live, no GCP credentials here — the same caveat every
  real adapter since Milestone 6 carries) and `InProcessQueueProvider`,
  what actually runs: enqueue just persists the job; the runtime
  discovers eligible jobs by querying the repository directly.
- `AgentJobRuntime` (`workers/event-processing`, finally real — a
  Milestone 0 stub until now) holds **no state of its own**. Every fact
  it needs — who holds a lease, how many attempts have run, which
  checkpoint it reached — lives in the persisted `AgentJob`. That's not
  a design nicety: it's what makes "survives a worker restart" true by
  construction rather than by luck, verified by a test that leases a job,
  discards the runtime instance entirely, builds a fresh one against the
  same repository, and confirms it reclaims the orphaned lease and
  finishes correctly.
- `runWorkerOnce` — leases, runs the registered executor, and on the
  result: succeeds, pauses `WAITING_APPROVAL` (never touched again until
  explicitly resumed — a duplicate resume is a no-op), or fails with
  exponential backoff up to `maxAttempts` before dead-lettering
  permanently.
- The one shipped executor, `plannedTask.execute`, demonstrates the
  runtime against Milestone 14's own leftover — an approved `PlannedTask`
  that had never actually run. No new external system was invented to
  demonstrate against: it moves the linked `WorkItem` through the real
  `BACKLOG → TODO → IN_PROGRESS` chain, requests a real `Approval` when
  the assigned skill needs one, and — once approved — moves it to
  `IN_REVIEW` (never `DONE` on its own: an AI-completed task claiming
  done without human review would skip exactly the oversight §22 and
  Milestone 11's QA workspace both exist for) and writes one real,
  correlated `AuditLogEntry`.
- Resuming a waiting job reuses the *existing* `Approval` decision path
  (`write-orchestrator.ts`'s dispatch, one more case alongside Jira/
  document/meeting/QA) rather than a new endpoint — a human approves an
  `agentJob.completeTask` approval exactly the way they approve any other
  action here.
- A real, request-count daily budget check (`AgentDefinition.budget.
  maxRequestsPerDay`) runs before every lease — deliberately not
  cost-based yet, since that depends on the still-open `generateStructured`
  token-usage gap (§54/Milestone 12).
- Tested against the exit criteria directly: enqueue-then-separately-
  execute, worker-restart survival via lease reclaim, approval pause and
  exactly-once resume, transient-failure retry with backoff, permanent
  dead-lettering, and idempotent enqueue — 20 new tests.
- Full verification caught a real build bug, not just a code one:
  `next build` failed the first time with "Cannot find module as
  expression is too dynamic" — google-gax (`@google-cloud/tasks`'s
  underlying library) resolves its proto files with requires webpack
  can't statically analyze. Fixed with `serverExternalPackages:
  ['@google-cloud/tasks']` in `apps/web/next.config.ts`, the standard
  fix: the import stays a real Node `require` at runtime instead of
  going through webpack's bundler, and `output: 'standalone'` still
  traces and copies its files into the runtime image.

</details>

<details>
<summary><strong>Coding Agent Execution (Milestone 16 — complete)</strong></summary>

- `startCodingAssignment` (`@pulseos/ai`) — a manager assigns an `ACTIVE`
  employee and an org-connected repository to a work item. Validates all
  three (active employee, connected repository — never a free-text repo
  name, so an unauthorized repository is refused by a tenant-scoped
  lookup — no already-active run on this work item), drafts a small,
  schema-validated `CodeChangePlan` the same honest-floor-then-
  `generateStructured` way every orchestrator here works, and enqueues a
  `codingAssignment.execute` job (§76) with the plan already attached —
  generated under the real caller's permissions, specifically so the
  executor (which runs under the durable runtime's zero-permission system
  context) never needs to call an `authorize()`-gated function itself.
- `LocalGitCodingRuntimeProvider` (`@pulseos/integrations-coding-runtime`)
  — no external coding-runtime vendor is named anywhere in the
  architecture or `.env.example` (same situation as speech-to-text,
  Milestone 9), so this is the one real, functioning implementation: real
  `git` subprocesses (no shell, so a commit message or file path can't be
  interpreted as a second command), a strict command allowlist (`git`;
  `npm` restricted to `ci`/`install`/`run`/`test` — deliberately no raw
  `node`, which would be an unrestricted escape hatch), a stripped child
  environment (no API keys or secrets reach it, not merely unused ones),
  a wall-clock timeout, and output redaction for known credentials plus
  generic secret-shaped patterns. Real process-level isolation — not the
  container/VM sandbox a production deployment would add (no Docker
  available here), documented as a real limitation, not assumed away.
- Credentials: a GitHub App installation token minted per-run, scoped
  down via GitHub's own `repositories`/`permissions` fields to exactly
  one repository and two permissions, embedded in the clone URL,
  redacted from every captured output, and explicitly revoked once the
  workspace tears down. Unverified live (no GitHub App configured here);
  the local git remote stand-in is what actually runs, minting nothing.
- The executor does provisioning, file changes, a pre-write secret scan,
  validation (`npm test` if the repo has one), diff, commit, and push all
  in one pass — never resumed mid-workspace, since a crashed attempt's
  temp directory isn't something a different worker can pick back up.
  Pushing the branch isn't approval-gated (isolated, reversible, nobody
  sees it yet); **opening the pull request is** — the milestone's own
  "require human review for pull requests." The resumed half is a single
  lightweight `createPullRequest` REST call through the same generic
  `Approval` decision path (`agentJob.completeTask`'s `code.
  proposePullRequest` sibling) every other action type here already uses.
  `production.mergePullRequest` has been `FORBIDDEN` since Milestone 5 —
  nothing in this stack ever grew a method policy would refuse anyway.
- Tested against the exit criteria directly: the full assignment →
  workspace → branch → change → validation → approval → PR-proposal
  scenario against a real local git remote, plus the required negative
  tests (unauthorized repository, duplicate active assignment, permission
  boundary, prohibited command, disallowed npm subcommand, timeout,
  duplicate PR creation, secret redaction) — 31 new tests.

</details>

<details>
<summary><strong>Unified Work Graph (Milestone 17 — complete)</strong></summary>

- `WorkRelation` — one generic, typed edge (source/relation/target,
  provenance, confidence, a validity window instead of a delete) that
  connects everything the platform already produces, rather than
  replacing any of it: `Goal` (Milestone 14) already is a "BusinessGoal,"
  `Commitment` (Milestone 9) already is a "Decision" — the graph treats
  both as nodes directly instead of duplicating them under a new name.
  Two genuinely new node types fill the real gaps: `TestRun` (a real QA
  verdict, recorded the moment a work item actually leaves `TESTING` for
  `DONE`/`FAILED`) and `Outcome` (did the delivered work achieve its
  intended business result — attached to a work item, optionally a
  release).
- A fixed, documented relation vocabulary — `DECIDED`, `REQUIRES`,
  `CREATED`, `ASSIGNED_TO`, `IMPLEMENTED_BY`, `VERIFIED_BY`,
  `DELIVERED_BY` all have a real backfill source today; `BLOCKS`,
  `DEPLOYED_AS`, `CAUSED` are declared for when real blocking/deployment/
  incident data exists (none does anywhere in this codebase yet) rather
  than invented against nothing.
- `backfillWorkRelationsForOrganization` derives every edge from
  already-persisted state — work-item assignment, Jira/PR external
  links, meeting commitments, coding runs, test runs, outcomes, and the
  QA workspace's own "most recently updated project requirement"
  heuristic (reused, not reinvented — honestly marked with reduced
  confidence, since it's a project-level heuristic, not a real per-item
  link). Deduplicated and idempotent — a re-run creates nothing new.
- `traverseWorkGraph` walks outgoing/incoming edges from a starting node
  — the same traversal answers "why," "what changed," "who owns this,"
  "what is blocked," and "what evidence proves completion" depending on
  which edges the caller looks at, without four separate query
  functions. Authorization is structural: every repository call is
  scoped by the caller's `TenantContext`, so a relation belonging to
  another organization is never fetched in the first place.
- The AI orchestrator's tool set gained `work.getGraphContext` — a work
  item's graph neighborhood with provenance/confidence, available to the
  model the same way `work.get`/`work.search` already are, without
  touching `askAi`'s existing fixed OBSERVE/UNDERSTAND sequence or any
  test that constructs its deps without a work graph.
- Tested against the exit criteria directly: one seeded task traversed
  end to end (meeting decision → requirement → work item → assignee →
  GitHub PR/coding run → QA test → outcome, every edge asserted for its
  own provenance and confidence), plus backfill idempotency, relation
  dedup, invalidation (kept queryable, excluded from a fresh traversal),
  tenant isolation, and permission-boundary refusals — 20 new tests.

</details>

<details>
<summary><strong>Knowledge & Communication Connectors (Milestone 18 — complete)</strong></summary>

- The exit condition asks for "at least one" knowledge connector and
  "at least one" communication connector, not all six named in the
  milestone's own scope list — Jira and GitHub each took a full milestone
  to build for real, so six in one pass was never a vertical slice. This
  builds the first of each, Confluence and Slack, behind one generalized
  contract; Teams/Loom/Outlook/Gmail are a repeat of an established
  pattern for later, not a redesign (`IntegrationProvider` already
  declares all six).
- `KnowledgeItem` — one normalized shape for external content regardless
  of source (a `type` discriminant, not a `ConfluencePage` entity and a
  `Message` entity duplicating the same fields), scoped to exactly one
  connected space/channel bound to one PulseOS project — "do not ingest
  an entire tenant" is structural, not a filter applied after the fact.
  `ConnectorSyncState` tracks cursor and health (`NEVER_SYNCED → HEALTHY
  ⇄ ERROR`) per scope, reused by both connectors.
- Correlation is deterministic only, this pass: a Jira issue key
  mentioned in a page's or message's title/excerpt, matched against an
  existing `WorkItem`'s linked issue, becomes a real `WorkRelation`
  (`KNOWLEDGE_ITEM --MENTIONS--> WORK_ITEM`, §78's vocabulary gains one
  entry) — `SYSTEM_DERIVED`, confidence `1.0`. AI-assisted/fuzzy
  correlation is explicitly not attempted.
- `ConfluenceCloudService`/`SlackApiService` are real REST adapters,
  unverified live (no Confluence site or Slack app configured here);
  `MockConfluenceService`/`MockSlackService` are what actually run —
  same `.env.example` pattern as every connector since Milestone 6.
  `verifySlackWebhookSignature` (the `v0:timestamp:body` HMAC-SHA256
  scheme, with real 5-minute replay-window rejection) is real, pure
  crypto, fully tested, same category as `verifyGitHubWebhookSignature`.
- Source ACLs are an honest, documented limitation, not a fake
  guarantee: preserving them would need either a per-external-user
  identity mapping (no PulseOS user is linked to a Confluence/Slack
  account anywhere in this codebase) or a per-project read gate (nothing
  here — `WorkItem` included — is gated by project membership; every
  read is organization-level, same as everywhere else in this app).
  `KnowledgeItem` reads are `knowledge.read`-gated the same way, and the
  architecture doc says so plainly rather than claiming a narrower
  guarantee this codebase can't yet back up.
- Tested against the exit criteria directly: connect → sync → normalize
  → correlate → evidence-backed graph traversal, plus the required
  duplicate/out-of-order-event handling (a resync refreshes rather than
  duplicates), revoked-token handling (a sync failure marks the
  connector `ERROR` without crashing and keeps the last-known-good
  cursor), disconnect cleanup (evidence kept, syncing stopped),
  connector-contract pagination tests shared in shape across both mocks,
  webhook-signature attack tests, and permission/tenant-isolation
  refusals — 24 new tests.

</details>

<details>
<summary><strong>AI Workforce Workspace (Milestone 19 — complete)</strong></summary>

- The exit condition is narrower than the milestone's own long feature
  list: configure and activate an AI QA Engineer, assign it through an
  approved AI COO plan, monitor its durable run, inspect cost and
  evidence, handle an escalation, pause it — a developer sees related
  task context without admin-only workforce configuration. Every one of
  those already had a real backend by the time this milestone started
  (Milestones 13-18); three genuinely didn't have a UI yet: monitoring a
  durable run, resolving an escalation, and the explicit status
  vocabulary itself.
- An AI employee's profile now shows its current `AgentJob`s and
  `CodingRun`s ("current runs and history") via a new, narrowly-scoped
  read (`listAgentActivity` — a standalone deps type, not a new required
  field on the shared `AgentServiceDeps` every lifecycle call site
  depends on). The explicit nine-label status vocabulary (Proposed,
  Waiting Approval, Queued, Running, Blocked, Verifying, Completed,
  Failed, Cancelled) is a presentation-layer mapping over
  `AgentJob`/`CodingRun`/`TaskPlan`'s own real statuses, not a new
  persisted entity — `Blocked`/`Verifying` are declared but unmapped,
  since neither has a real backing state today.
- The AI COO (Goals) view gained task-dependency resolution, the plan's
  estimated cost (already returned by the API, never rendered before), a
  link from an assigned task to its employee's profile, and a working
  "Resolve" action on escalations — `resolveEscalationForContext` has
  existed since Milestone 14; the UI simply never called it.
- The QA workspace gained a live "AI employee activity" panel next to
  Milestone 11's requirement/evidence view — a coding run's current
  status and, once one exists, its PR link, satisfying "expected
  completion proof" for whichever task an AI QA Engineer (or Developer
  Agent) is actively working.
- The Universal Work Inbox (`/org/[slug]/inbox`) unifies WorkItems
  actually needing action, pending approvals, and open escalations into
  one priority-ordered list — deliberately *not* a second
  Jira/GitHub/QA/meeting deduplication pass, since this system already
  funnels all of those into `WorkItem` upstream (Milestones 6/7/9/11/17);
  re-deduplicating them again here would duplicate logic the rest of the
  architecture already owns.
- Role-based visibility for admin-only workforce configuration was
  verified, not newly built: `agent.manage` gates every mutation control
  on the Workforce page; `agent.read` alone (every internal role) grants
  read-only access to the same page.
- Tested as pure logic, deliberately: the status-vocabulary mapping and
  the Inbox's merge/priority logic are both plain functions, testable
  under this repo's existing node-environment vitest config with zero
  new test infrastructure — real component-render, end-to-end, and
  accessibility tests are an honest, named gap (no jsdom/React Testing
  Library harness exists yet), the same class of limitation as "no
  signed-in browser session" this entire session has carried since
  Milestone 1. Plus an authorization test across
  admin/manager/developer/QA/viewer-shaped roles on the new activity
  read path — 16 new tests.

</details>

<details>
<summary><strong>Evaluation, Observability, Budgets, and Production Governance (Milestone 20 — complete)</strong></summary>

- The final milestone in the 13-20 arc. Its own long feature list
  (full observability stack, an 8-level budget hierarchy, six-plus
  connector cost tracking) is narrowed to what the exit condition
  concretely requires — architecture §81 names the cut explicitly.
- `OrganizationBudget` (`packages/domain/src/organization-budget.ts`)
  — a real, enforced, per-organization request-count cap. Wired
  directly into `runWorkerOnce` (§76's durable runtime, Milestone 15):
  a job for an over-budget organization is left `QUEUED` rather than
  leased, proven by a test that configures a budget and confirms the
  hard stop, plus a test confirming an organization with no configured
  budget is never limited. This is a second, coarser layer above the
  existing per-agent daily-budget check — not a replacement for it.
  Real dollar-cost budgets are explicitly not built this pass — they
  depend on the still-open `generateStructured` token-usage gap
  (Milestone 12) — named honestly rather than faked.
- Rate limiting gained two new categories (`AUTH`, `WEBHOOK`) on top
  of Milestone 12's coverage: sign-in (`POST /api/auth/session`, keyed
  by client IP) and both public webhooks (GitHub, Slack — keyed by
  repository/channel), via a new `enforceRateLimitByKey` helper that
  follows the existing `@precontext` justification pattern for routes
  with no `TenantContext` yet.
- `FallbackAIModelProvider` (`packages/ai/src/providers/fallback-provider.ts`)
  wraps a primary `AIModelProvider` with a fallback one — a primary
  outage degrades to the fallback's response instead of failing the
  call outright. A mid-stream `streamText` failure deliberately still
  propagates rather than silently falling back, since already-streamed
  output can't be un-sent to a caller. 6 tests.
- `traceGoal` (`packages/application/src/services/goal-trace-service.ts`)
  — one grounded view of everything a goal produced: task plans, agent
  runs, approvals, audit-log entries, coding runs, escalations. Built
  correctly only after catching a real modeling mistake mid-session:
  `AgentRun` carries no `correlationId` of its own — the correct path
  is `AgentJob.correlationId === goalId`, then that job's own
  `agentRunId`. `GET /api/org/[slug]/goals/[goalId]/trace` exposes it.
- A real, versioned (`eval-dataset.v1`) evaluation suite — 42 scenarios
  across 6 dimensions (grounding, tool choice, permission compliance,
  completeness, cost, verification) and 9 categories (planning, skill
  selection, evidence grounding, duplicate prevention, bug extraction,
  tool use, coding, verification, refusal/escalation), written as
  ordinary vitest tests under `packages/ai/src/__tests__/evaluation/`.
  Because CI already runs `npm test` on every push/PR, this is a real
  regression gate with zero new CI wiring — directly satisfies the
  exit condition's own example (a deliberately regressed planner or
  unsafe tool-selection change fails CI), proven by a table-driven
  case that requires `production.deploy` to classify `FORBIDDEN`.
- Five operational runbooks (`docs/runbooks/`) — failed jobs and dead
  letters, model/token failures and runaway cost, a compromised
  connector, a coding-runtime incident, and data deletion — each
  grounded in this codebase's real entities and mechanisms (§74-§81),
  not generic operations boilerplate.
- `docs/PRODUCTION_READINESS.md` — a per-dimension synthesis
  (security, reliability, cost, observability, testing, deployment)
  built from this session's actual, current verification evidence,
  cross-referenced against every open gap in this file's own "Known
  gaps carried forward" list — not a hand-checked box list.
- Explicitly not built: a metrics/tracing backend (no vendor is named
  anywhere in the architecture doc or `.env.example`, the same
  reasoning applied to transcription since Milestone 9), the full
  multi-level budget hierarchy, cost-based (rather than request-count)
  budget enforcement, and rehearsing the new runbooks against a live
  incident.
- Tests: `organization-budget.test.ts` (4), `fallback-provider.test.ts`
  (6), plus the 42-scenario evaluation suite split across
  `table-driven-scenarios.test.ts` (34) and
  `orchestrator-scenarios.test.ts` (8), plus 2 new tests directly
  proving the budget hard-stop in `runWorkerOnce` — 54 new tests (503
  total, up from 449).
- Full-repo `lint`/`typecheck`/`test`/`build` all pass.

</details>

<details>
<summary><strong>Production Agent Runtime Closure (Milestone 21 — complete)</strong></summary>

- The first milestone of a new, separate arc
  ([`docs/milestones/PulseOS_10_of_10_Execution_Plan.md`](docs/milestones/PulseOS_10_of_10_Execution_Plan.md),
  Milestones 21-26) — closes real concurrency, delivery, and
  idempotency gaps in the durable runtime (Milestone 15) before any
  further product/visual work, per the plan's own sequencing
  rationale: visual polish cannot compensate for an unreliable demo.
- **Atomic leasing**: `AgentJobRepository.tryLease` replaces a real
  race — two workers could both pass a peek-then-check before either
  wrote, letting the second `update` silently clobber the first.
  In-memory: a single synchronous critical section, genuinely atomic
  under Node's event loop (no `await` inside it). Firestore: a real
  `runTransaction`, the same primitive the `organizationSlugs`
  slug-lock already uses. Proven by a 20-concurrent-worker race test —
  the job's real side effect runs exactly once.
- **Atomic idempotent enqueue**: the same fix, one layer up
  (`createIfAbsentByIdempotencyKey`) — a concurrent double-enqueue for
  one real-world event now produces exactly one stored job.
- **Pause actually stops work**: a paused AI employee's already-queued
  job now stays queued — previously pausing only blocked *new*
  assignment creation.
- **Automatic dead-letter escalation**, scoped honestly: a
  goal-delegated job that exhausts every retry raises a real,
  human-resolved `Escalation` — the same entity Milestone 14 built,
  now also reachable from a runtime failure, not just a planning-time
  one. Deliberately does not cover standalone (non-goal) coding
  assignments yet — a named, real gap, not a silent one.
- **Cloud Tasks OIDC verification**, real code: the worker webhook
  requires a real Google-signed token when configured, falling back to
  the original shared-secret check otherwise — a distinct path, not a
  weaker production default.
- **External-write idempotency**: GitHub PR creation now recovers from
  GitHub's own "already exists" conflict instead of retrying an
  already-succeeded action into a dead letter; Jira issue creation
  closes the crash window between a successful write and recording it.
- Explicitly not built this pass: meeting/document upload idempotency
  (lower risk, nothing auto-retries those uploads today), a live OIDC
  round-trip against real Cloud Tasks, a 72-hour staging soak, and
  full policy-driven replanning beyond the dead-letter case — all
  infrastructure-bound or reasoned through in architecture §82, not
  silently skipped.
- Tests: 17 new across `agent-job-runtime.test.ts`,
  `agent-job-service.test.ts` (new), `verify-cloud-tasks-oidc.test.ts`
  (new), `cloud-tasks-queue-provider.test.ts` (new),
  `coding-run-executor-pr-idempotency.test.ts` (new), and
  `write-orchestrator.test.ts` — 520 total, up from 503.
- Full-repo `lint`/`typecheck`/`test`/`build` all pass.

</details>

### Verified by tests

520 passing tests (10 skip without the Firestore emulator), including three
suites written as attacks rather than features, plus an end-to-end test of
the platform's core demo scenario (meeting → bug proposal → approval → Jira
issue → developer's #1 focus):

- **Cross-tenant isolation** at the route level — an Org A session cannot read
  or write Org B's members, invitations, projects, or work items through any
  API path; rejected writes are followed by a read proving the target is
  unchanged.
- **Tenant enumeration** — responses for a real organization and a nonexistent
  one are byte-identical.
- **Transition enforcement** — an illegal status change requested directly
  through the API is rejected with `CONFLICT`.
- **OAuth state CSRF** — a forged or replayed `state`, a state whose nonce
  doesn't match the issuing browser's cookie, and a reused (already
  consumed) state are all rejected.

## Requirements

- Node.js 22 (see [.nvmrc](.nvmrc))
- npm 10+
- A Java runtime — only for the Firebase emulators and integration tests

## Getting started

```bash
npm install
cp .env.example apps/web/.env.local   # placeholders only; fill in locally
npm run emulators                     # in one terminal (needs Java)
npm run dev                           # in another → http://localhost:3000
```

`apps/web/.env.local`, not the repo root: `next dev`/`next build` run with
`apps/web` as their working directory (`npm run dev` delegates to
`npm run dev --workspace @pulseos/web`), and Next.js only auto-loads
`.env.local` from wherever it's actually invoked from. A root-level
`.env.local` is silently ignored by the app itself — nothing in this repo
loads it from there.

Then: sign up → create an organization → **Projects → Add demo data** to
populate the §59 demo project, or create your own project and work items.

Health endpoint: <http://localhost:3000/api/health>

## Scripts

| Command                    | Description                                       |
| -------------------------- | ------------------------------------------------- |
| `npm run dev`              | Run the web app in development                    |
| `npm run build`            | Production build of the web app                   |
| `npm start`                | Serve the production build                        |
| `npm run lint`             | ESLint across every workspace                     |
| `npm run typecheck`        | `tsc --noEmit` in every workspace                 |
| `npm test`                 | Vitest — integration tests skip without emulators |
| `npm run test:integration` | Starts the emulators, runs the full suite         |
| `npm run emulators`        | Firestore :8080, Auth :9099, UI :4000             |
| `npm run format`           | Prettier write                                    |

CI runs lint, typecheck, test, emulator-backed integration tests, and a Docker
image build on every push and pull request — see
[.github/workflows/ci.yml](.github/workflows/ci.yml).

## Layout

Modular monorepo using npm workspaces (architecture §48). Internal packages
are consumed as TypeScript source — there is no per-package build step.

```text
apps/web                     Next.js App Router application
packages/domain              Entities, value objects, state transitions   ← implemented
packages/application         Application services / orchestration         ← implemented
packages/database            Repository interfaces + Firestore impls      ← implemented
packages/auth                Authentication, tenant context, RBAC         ← implemented
packages/shared              Dependency-free cross-cutting primitives     ← implemented
packages/ai                  Model abstraction, agent contract, tools     ← implemented
packages/events              Domain events, Pub/Sub abstraction           ← implemented (in-process)
packages/storage             Cloud Storage abstraction                    ← implemented
packages/integrations/jira   Jira adapter                                 ← implemented
packages/integrations/github GitHub adapter                               ← implemented
workers/document-processing  Document extraction pipeline                 ← implemented
workers/meeting-processing   Meeting/transcript processing pipeline       ← implemented
packages/ui                  Shared presentational components             (stub)
packages/validation          Shared input validation schemas              (stub)
packages/observability       Structured logging, correlation ids          (stub)
workers/event-processing     Domain event handlers                        (stub — boundary only)
docs                         Architecture, milestones, implementation notes
```

The layering rule (architecture §47) is:

```text
UI → Route/Server Action → Auth → Tenant Context → Authorization
   → Application Service → Domain → Repository/Integration Port → Firestore/Jira/GitHub
```

React components must never call Firestore, Jira, or GitHub directly.
`@pulseos/database` and `@pulseos/auth` are server-only — the Admin SDK
bypasses Firestore security rules.

## Stack

Next.js 16 (App Router) · React 19 · TypeScript 6 · Tailwind CSS 4 ·
shadcn/ui · Vitest · ESLint 9 · Docker/Cloud Run · Firestore · Pub/Sub ·
Cloud Storage · Firebase Auth.

TypeScript is pinned to 6.x (`typescript-eslint` peer-caps below 7) and ESLint
to 9.x (`eslint-plugin-react` does not yet support 10).

## Local Firebase

Firestore and Firebase Auth run locally through the **Firebase Emulator
Suite** — no GCP project and no credentials are needed to develop or to test.

```bash
npm run emulators          # Firestore :8080, Auth :9099, UI :4000
npm run test:integration   # starts the emulators, runs the full suite
```

The emulators require a **Java runtime**; `npm test` does not, and integration
tests skip themselves when `FIRESTORE_EMULATOR_HOST` is unset. That skip is
loud — a green `npm test` does **not** mean the Firestore layer was exercised.

Direct client access to Firestore is denied by
[firestore.rules](firestore.rules): all access goes through the server, which
uses the Admin SDK. See [docs/security.md](docs/security.md).

## Docker

```bash
docker build -t pulseos-web .
docker run --rm -p 8080:8080 -e PORT=8080 pulseos-web
```

The image is Cloud Run compatible: listens on `$PORT`, stateless, runs as a
non-root user, handles SIGTERM, and exposes `/api/health`.

## Environment variables

[.env.example](.env.example) lists every expected variable, grouped by
category (architecture §62). It contains **placeholders only** — never commit
real values. `.env.local` is gitignored; production values come from Secret
Manager. Only `NEXT_PUBLIC_*` variables reach the browser.

## Known gaps

Real, and to be closed before any deployment:

1. **CI has run and passed against `main`** (lint, typecheck, test, build,
   and a real Docker image build — see `.github/workflows/ci.yml`), but only
   against the commit `main` was last pushed at; the workflow triggers on
   push to `main`, on pull requests, and on manual dispatch, not on push to
   `dev`, so `dev`'s work (including everything in this milestone) has not
   yet been validated by CI in the cloud. Docker itself is still not
   installed on this development machine, so a local `docker build` remains
   unverified here specifically — CI's build is the only real evidence a
   Docker image builds at all.
2. **Firestore integration tests have never executed** — they need a JRE for
   the emulator. Every Firestore repository is therefore unverified against
   real Firestore, including the ones added across Milestones 5-11; the
   in-memory implementations are what the test suite actually exercises.
3. **Invitations are not emailed.** The acceptance link is returned in the API
   response instead — deliberately visible rather than silently dropped.
4. **Rate limiting covers AI-triggered actions, core writes, sign-in, and
   both public webhooks** (§52/§81) — the rest of the write surface
   (members, integration connect/disconnect, demo-seed) still has none.
   Audit logging is real as of Milestone 5.
5. **`AnthropicProvider` and `JiraCloudService`/OAuth are real but unverified
   live** — no `ANTHROPIC_API_KEY` and no registered Atlassian OAuth app
   exist in this environment. The labelled mock adapter is what actually
   runs, exactly as `.env.example` documents. Relatedly, `EnvSecretStore`
   cannot persist a token obtained at OAuth callback time — it only reads
   from the environment by design (§53) — so completing the real Jira OAuth
   flow needs the Secret-Manager-backed store Milestone 12 adds.
6. **`ActionMode` (SUGGEST/ASSISTED/AUTONOMOUS) isn't configurable
   per-organization yet.** `classifyAction` implements §22's fixed policy
   table only.
7. **`npm run lint` across the full monorepo can exceed Node's default
   heap** now that it spans 18 type-aware workspaces. Every package lints
   clean individually;
   `NODE_OPTIONS=--max-old-space-size=8192 npm run lint` succeeds for the
   whole repo. CI's actual behavior is unverified (gap #1).

This list predates the 13-20 AI-workforce arc and only covers the
original MVP (Milestones 0-11). For the full, current gap list across
every milestone through 20, see `docs/CURRENT_TASK.md`'s "Known gaps
carried forward" (23 items) and `docs/PRODUCTION_READINESS.md`.

## Documentation

- [docs/architecture.md](docs/architecture.md) — product-level source of truth
- [docs/AGENT_PROTOCOL.md](docs/AGENT_PROTOCOL.md) — process rules for coding agents
- [docs/CURRENT_TASK.md](docs/CURRENT_TASK.md) — what is done and what is next
- [docs/milestones/](docs/milestones/) — milestone-by-milestone build plan
- [docs/security.md](docs/security.md) — how tenancy, authorization and
  sessions are actually implemented, including the pre-context lookup audit
  table
- [docs/testing.md](docs/testing.md) · [docs/gcp-deployment.md](docs/gcp-deployment.md)

## Contributing rules

Changes to authentication, authorization, multi-tenancy, OAuth, secrets,
external write permissions, database migrations, billing, agent autonomy
policy, or production deployment require human approval before merge
(architecture §68). Milestones 1 and 2 touched the first three; Milestone 6
added OAuth and the first real external write path; Milestone 7 added a
second OAuth/App-auth flow and a public webhook endpoint; Milestone 11 added
`meeting.upload` to the `QA` role for screenshot evidence.
