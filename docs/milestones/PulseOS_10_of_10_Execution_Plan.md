# PulseOS — 10/10 Execution Plan

**Target:** Raise PulseOS from a strong technical prototype into a dependable, differentiated, YC-ready AI operating system for software teams.

**Current baseline (7 September 2026):**

| Dimension | Current | Target |
|---|---:|---:|
| Agent execution reliability | 4.5/10 | 10/10 |
| Product experience | 5.5/10 | 10/10 |
| Visual differentiation | 5/10 | 10/10 |
| YC product readiness | 5/10 | 10/10 |

The target does **not** mean adding more pages or more AI employee types. It means making one core outcome exceptional:

> A manager states an outcome. PulseOS understands the evidence, creates a safe plan, assigns the right human or AI employee, tracks execution, asks for approval at the correct moment, and proves the outcome—without the team hunting across Jira, GitHub, meetings and chat.

## Product north star

Optimize this question:

> **How quickly can a person understand what matters and cause the correct work to happen?**

The flagship flow is:

```text
Evidence → Decision → Goal → Plan → Delegation → Execution → Approval → Code/Work → QA → Verified Outcome
```

PulseOS remains:

- An AI execution layer, not a Jira clone.
- A coordination system, not an employee-surveillance product.
- Human-governed for consequential actions.
- Evidence-first: every answer, recommendation and action must explain its source.
- Role-aware: Owner/Manager, Product Owner, Developer and QA should not receive the same interface.

## What “10/10” means

### Agent execution reliability — 10/10 gate

- No known P0 or P1 runtime correctness defect.
- Every approved agent assignment creates one durable job and one queue wake-up.
- Concurrent workers cannot lease the same job.
- Jobs recover after worker termination without duplicate external writes.
- Retries, timeouts, cancellations, approvals and dead letters work end to end.
- Actual model requests, tokens, latency and estimated USD cost are recorded per run.
- A 72-hour staging soak completes without lost or duplicated work.
- Failure-injection tests prove recovery for worker crash, provider timeout, queue redelivery and GitHub/Jira error.

### Product experience — 10/10 gate

- A new manager reaches useful value within 5 minutes of connecting or loading demo data.
- The opening screen answers: what needs attention, why, who owns it and what decision is required.
- A manager understands team status in under 10 seconds without visiting multiple pages.
- A developer sees one ranked focus item, context, blocker, code state and next action.
- At least 80% of core tasks can be started through search, command palette or contextual actions.
- The main navigation has no more than five primary destinations.
- Five target users complete the golden flow without facilitator help; at least four rate it 9/10 or better.

### Visual differentiation — 10/10 gate

- Dark, developer-native visual language with one controlled accent color.
- Minimal cards; hierarchy comes from typography, spacing, grouping and progressive disclosure.
- A recognizable execution timeline/graph becomes the visual signature of PulseOS.
- Keyboard-first interaction for search, navigation, approvals and common actions.
- Responsive behavior verified at mobile, tablet and desktop widths.
- WCAG 2.2 AA for core flows, including keyboard navigation and visible focus.
- No generic dashboard template appearance in comparative user testing.

### YC product readiness — 10/10 gate

YC readiness cannot be earned from code alone. It requires product evidence:

- One sharp initial customer: software teams of approximately 5–30 people using Jira and GitHub, with managers losing time to fragmented execution context.
- One-sentence explanation understood by 8 of 10 target users.
- At least five design partners using the real product.
- At least three teams active weekly for four consecutive weeks.
- At least two teams willing to pay or sign a pilot commitment.
- Measured reduction in manager status-gathering time or delivery follow-up work of at least 30%.
- A three-minute live demo that produces the same outcome reliably.
- A credible answer to “why now?”, “why this wedge?”, “why you?” and “why won’t Jira/GitHub/Microsoft simply build it?”

---

# Milestone 21 — Production Agent Runtime Closure

**Primary score moved:** Agent execution reliability 4.5 → 7.5

## Goal

Make the existing agent runtime correct under real production concurrency, delivery and recovery conditions before expanding agent capabilities.

## Plan

### 1. Connect durable persistence to queue delivery

- Extend the job-enqueue service dependency with `QueueProvider`.
- Persist the `AgentJob` first.
- Call `queue.enqueue()` only after persistence succeeds.
- Use a deterministic Cloud Tasks task name derived from the job ID/idempotency key.
- Treat “task already exists” as successful idempotent delivery.
- Add an outbox record or equivalent recovery scanner so a process crash between persistence and queue creation cannot strand a job.
- Re-enqueue retries using the job’s next `scheduledAt` value.
- Re-enqueue approval resumes and explicitly scheduled jobs.

### 2. Use one worker-authentication model

Choose and implement Google OIDC verification for Cloud Tasks:

- Validate issuer, audience, signature, expiry and configured service-account identity.
- Remove the conflicting shared-secret-only contract from production mode.
- Keep a clearly separated local-development authentication mechanism.
- Reject tokens for the wrong audience or service account.

### 3. Make leasing atomic

- Replace query-then-update leasing with a Firestore transaction.
- Re-read the candidate inside the transaction.
- Verify status, `scheduledAt` and lease expiry inside the transaction.
- Write lease owner, lease expiry and attempt atomically.
- Use worker/job fencing so a stale worker cannot overwrite a result after losing its lease.

### 4. Fix runtime state semantics

- Back `BLOCKED` and `VERIFYING` with real domain/runtime states or remove them from the UI vocabulary.
- Pausing an AI employee must prevent new leases.
- Define policy for already-running jobs when an employee is paused: finish safely, request cancellation, or block at the next checkpoint.
- Implement automatic supervisor escalation when retries are exhausted.
- Implement policy-driven replanning for: employee unavailable, skill unavailable, budget exhausted and task dead-lettered.

### 5. Correct idempotency boundaries

- Create database-level uniqueness for job idempotency keys within an organization.
- Store external-write idempotency keys for Jira writes and GitHub PR creation.
- Add idempotency to meeting and document submission.
- Ensure queue redelivery cannot create duplicate PRs, Jira issues or WorkItems.

## Expected files/areas

- `packages/application/src/services/agent-job-service.ts`
- `packages/database/src/firestore/firestore-agent-job-repository.ts`
- `packages/events/src/cloud-tasks-queue-provider.ts`
- `workers/event-processing/src/agent-job-runtime.ts`
- `apps/web/src/app/api/workers/agent-jobs/route.ts`
- Agent, goal, approval and external-write services
- Firestore index/rules configuration where required

## Acceptance criteria

- Approving a plan persists jobs and creates matching queue wake-ups.
- Two workers racing for one job produce exactly one lease winner.
- Killing a worker after a checkpoint allows another worker to resume correctly.
- Queue redelivery produces no duplicate WorkItem, Jira issue, branch or PR.
- A paused employee receives no new job.
- A dead-lettered job creates a visible, actionable escalation.
- A failed assignment can be re-planned without losing the original plan or evidence.

## Tests required

- Firestore transactional concurrency test with at least 20 racing lease attempts.
- Queue/persistence crash-window integration test.
- OIDC authentication tests: valid, expired, wrong audience, wrong issuer, wrong service account.
- Worker termination and lease-expiry recovery test.
- Queue redelivery idempotency tests for every external write.
- Pause/cancel/resume/dead-letter/replan end-to-end tests.

## Risk

Adding a queue call without an outbox creates a new lost-job failure window. The persistence-to-delivery guarantee must be designed as one reliability unit.

---

# Milestone 22 — Runtime Truth, Cost and Operational Proof

**Primary score moved:** Agent execution reliability 7.5 → 10

## Goal

Make every run explainable, measurable and operable under real failure—not merely represented by configured budgets or deterministic unit tests.

## Plan

### 1. Wire provider fallback correctly

- Build the fallback provider in the production composition root.
- Define which errors allow fallback: availability, rate limit and selected timeouts.
- Do not fall back for validation, authorization, safety or malformed-output failures.
- Record fallback provider, reason, latency and model in the run trace.

### 2. Implement actual usage accounting

- Change all model-provider methods, including structured generation, to return normalized usage.
- Persist input tokens, output tokens, cached tokens, model, provider, latency and estimated USD cost.
- Aggregate usage by organization, goal, employee, run and day/month.
- Replace job-count budgets with actual model-request and cost budgets.
- Validate budgets as finite, non-negative integers/decimals according to their unit.
- Use preflight estimated limits and post-call actual accounting.

### 3. Add structured observability

- Standard correlation chain: organization → goal → plan → assignment → job → agent run → tool call → approval → coding run → outcome.
- Emit structured logs for state changes and external calls without raw secrets or sensitive document contents.
- Add metrics for queue delay, execution latency, retries, dead letters, approvals waiting, provider errors, cost and success rate.
- Add traces around model calls, queue delivery, tools and external APIs.
- Add alert thresholds and operational dashboards.

### 4. Expand evaluation beyond deterministic policy tests

- Retain deterministic regression tests.
- Add real-model evaluation datasets for planning quality, grounding, task completeness, duplicate prevention and safe tool selection.
- Add prompt-injection datasets for documents, meetings, Slack and Confluence.
- Add a release gate for regression beyond agreed thresholds.

### 5. Prove staging reliability

- Run real Firestore, Cloud Tasks, Cloud Run, GitHub App, Jira sandbox and selected AI provider in staging.
- Conduct failure injection and a 72-hour soak.
- Rehearse dead-letter recovery, provider outage and credential rotation runbooks.

## Acceptance criteria

- Every model call has actual usage and cost data.
- Budget enforcement matches actual request/cost semantics and never blocks the first valid request incorrectly.
- Fallback is confirmed through the real production dependency path.
- A single trace reconstructs the full outcome chain.
- Alerts fire for dead letters, queue delay and abnormal cost.
- 72-hour staging soak reports zero lost jobs and zero duplicate external writes.
- Production-readiness document contains command/run evidence, not completion assertions.

## Tests required

- Provider fallback integration tests through the composition root.
- Usage normalization tests for each provider method.
- Budget boundary and concurrency tests.
- Redaction tests for logs/traces.
- Live staging smoke suite and fault-injection scenarios.
- Evaluation regression gate in CI.

## Risk

Observability can leak sensitive data. Store identifiers, classifications and metrics by default; raw prompts and source content require explicit retention policy and access controls.

---

# Milestone 23 — One-Surface Product Experience

**Primary score moved:** Product experience 5.5 → 8.5

## Goal

Replace the collection-of-dashboards experience with one calm, role-aware execution surface.

## Plan

### 1. Replace navigation sprawl

Reduce primary navigation to:

1. **Today** — role-specific attention and next actions.
2. **Work** — goals, projects and execution items.
3. **AI Workforce** — employees, plans, runs and performance.
4. **Search** — universal evidence and work retrieval.
5. **More** — integrations, members, documents, meetings and settings.

Existing routes may remain internally, but the user should not be asked to understand the data model to navigate the product.

### 2. Build the Today surface

#### Owner/Manager Today

- What changed since yesterday.
- Developers/AI employees: working now, next work, blockers and commitments.
- Delivery risks with evidence and confidence.
- Decisions waiting for the manager.
- Outcomes progressing, stuck or at risk.
- “Why does this matter?” and “Take action” directly beside each signal.

#### Developer Today

- One primary focus item.
- Why it is first.
- Requirement and acceptance criteria.
- Latest relevant decision/meeting context.
- Dependency/blocker state.
- Branch, PR, review and CI status.
- One clear next action.

#### Product Owner Today

- Requirements needing clarification.
- Duplicate/conflicting requests.
- Pending plan approvals.
- Delivery impact of changed requirements.
- Evidence behind each proposal.

#### QA Today

- Ready to test, failed and retest queues.
- Requirement, acceptance criteria, implementation and PR evidence together.
- AI-suggested scenarios as editable suggestions.
- One-flow failure-to-linked-bug creation.

### 3. Create the universal command palette

- Open with `Cmd/Ctrl + K`.
- Search goals, people, work, requirements, meetings, documents, PRs and outcomes.
- Start actions: create goal, ask AI, upload evidence, report blocker, approve/reject, open person/project.
- Permission-filter commands before display and again before execution.

### 4. Add “Drop Anything”

- One entry point for meeting audio, PDF, screenshot, pasted text and URLs.
- Immediately show detected source type and proposed interpretation.
- Create proposals only—never silently create consequential work.
- Show duplicates, evidence and required approval before write.

### 5. Replace generic inbox entries with outcome-oriented decisions

Each item must contain:

- What happened.
- Why it matters.
- Affected goal/project/person.
- Evidence and confidence.
- Recommended action.
- Direct approve, reject, assign, resolve or inspect control.

## Acceptance criteria

- No role sees more than five primary navigation destinations.
- A manager can identify the biggest blocker and owner within 10 seconds.
- A developer reaches their most important task in one interaction after sign-in.
- Inbox actions deep-link to the exact record, not a general page.
- Search and command palette cover at least 80% of high-frequency tasks.
- New users complete the core scenario without knowing Jira terminology.

## Tests required

- Component tests for every role-specific Today state.
- Keyboard-navigation tests for command palette and contextual actions.
- Permission tests for command visibility and execution.
- Mobile/tablet/desktop browser tests.
- Loading, empty, partial-sync and failure-state tests.
- Five moderated usability sessions recorded against a common task script.

## Risk

Do not remove capabilities while simplifying navigation. Consolidate discovery and presentation; keep permission boundaries and existing routes stable during migration.

---

# Milestone 24 — Distinctive Developer-Native Design System

**Primary score moved:** Visual differentiation 5 → 10; Product experience 8.5 → 10

## Goal

Give PulseOS a recognizable product identity that communicates intelligence, control and execution—not a generic analytics dashboard.

## Design direction

- Default dark interface; optional light mode can follow the same tokens.
- Near-black neutral background, one electric accent, restrained semantic colors.
- Strong typography and information density suitable for developers.
- Minimal rounded containers; reserve cards for objects that genuinely need boundaries.
- Use lines, indentation, tabs, split panes and timelines to communicate relationships.
- Subtle motion only for state transitions, execution progress and causal navigation.
- No decorative gradients that compete with operational information.

## Signature visual: Execution Thread

Create one reusable visual primitive that represents:

```text
Source evidence → Decision → Goal → Plan → Assigned worker → Run → Approval → PR/Test → Outcome
```

Requirements:

- Compact enough for Today and Work Item views.
- Expandable into a detailed trace.
- Shows current state, failures, approvals and evidence provenance.
- Clicking a node opens its detail without losing context.
- Distinguishes human actions, AI actions and external-system events.

This should become the recognizable PulseOS visual—not another KPI chart.

## Component system

Build and document:

- Application shell and collapsible navigation.
- Command palette.
- Split-pane master/detail layout.
- Execution Thread.
- Attention row.
- Evidence chip/popover.
- Confidence indicator.
- Human/AI ownership indicator.
- Approval bar.
- Run-state indicator.
- Inline activity/terminal output.
- Empty, loading, stale-sync, offline, permission-denied and failure states.

## Interaction principles

- One primary action per state.
- Every AI recommendation exposes “Why?” and evidence.
- Progressive disclosure: summary first, trace second, raw evidence last.
- Preserve context when moving between goal, task, code and QA.
- Keyboard shortcuts have visible discoverability.
- Avoid hover-only information.
- Never use color alone for state.

## Acceptance criteria

- All core role flows use the shared design system.
- No header link wrapping at any supported width.
- Full keyboard operation for sign-in-after-entry, Today, search, goal planning, approval and QA bug creation.
- Core screens pass WCAG 2.2 AA automated checks and manual keyboard review.
- Five target users can distinguish PulseOS from generic Jira/Linear dashboard screenshots and explain its execution-thread concept.
- At least four of five target users rate visual clarity and perceived quality 9/10 or better.

## Tests required

- Storybook or equivalent isolated component states.
- Visual-regression screenshots at defined breakpoints.
- Axe accessibility tests for core pages.
- End-to-end keyboard-only journeys.
- Reduced-motion and high-contrast checks.

## Risk

Do not redesign every page independently. Complete the shell, tokens and signature primitives first; then migrate flows in priority order: Today → Work Item → Goal/Plan → Approval → AI Workforce → QA.

---

# Milestone 25 — Magical Golden Path and Real Integrations

**Primary score moved:** YC product readiness 5 → 8

## Goal

Make the value proposition undeniable through one reliable three-minute workflow using real systems.

## Initial wedge

**Target user:** Engineering manager/founder of a 5–30 person software team using Jira and GitHub who spends excessive time collecting status, finding blockers and translating decisions into follow-up work.

**Promise:**

> PulseOS tells you what changed, what is blocked and what should happen next—then safely coordinates the work across your team and AI employees.

Do not market all connectors and personas equally at first.

## Golden demo

### Starting state

- Jira project connected.
- GitHub repository connected.
- One meeting/document source loaded.
- Human team and at least two governed AI employee definitions available.

### Three-minute sequence

1. Manager opens **Today** and sees a decision from a meeting conflicting with an active Jira item.
2. PulseOS explains the conflict with source evidence.
3. Manager creates or confirms an outcome in plain language.
4. AI COO proposes a dependency-aware plan and selects eligible human/AI owners.
5. Manager adjusts one task and approves the plan.
6. Durable jobs begin and the Execution Thread updates live.
7. Coding employee inspects the repository, changes code and runs tests inside hardened isolation.
8. PulseOS requests human approval before PR creation.
9. PR, test and Jira state appear in the same thread.
10. QA verifies criteria and PulseOS marks the outcome complete only when evidence exists.

## Required integration work

- Verify Jira OAuth, project mapping, reads and idempotent writes live.
- Verify GitHub App installation, webhook delivery, repository-scoped tokens, branch push and PR creation live.
- Verify the selected real AI provider with fallback, usage and cost accounting.
- Process Slack events rather than only acknowledging them, if Slack is included in the demo.
- Defer Teams, Loom, Outlook and Gmail from the initial demo unless a design partner requires one; breadth must not delay proof.

## Acceptance criteria

- The same demo succeeds 20 consecutive times in staging without manual repair.
- Median demo duration is under three minutes, excluding human explanation.
- Every AI assertion and action has inspectable evidence.
- No duplicate external records occur during retries or webhook redelivery.
- A nontechnical founder can understand the value without hearing the architecture.
- Demo data can be reset safely and predictably.

## Tests required

- Browser E2E test of the complete golden path.
- Live Jira/GitHub staging contract tests.
- Webhook redelivery and out-of-order event tests.
- Repository change/test/PR evidence validation.
- Demo reset and repeatability test.

## Risk

Do not demonstrate fake autonomy. If an external integration is mocked, label it clearly and do not use that run as investor/customer proof.

---

# Milestone 26 — YC Evidence and Design-Partner Validation

**Primary score moved:** YC product readiness 8 → 10

## Goal

Turn PulseOS from a convincing build into a company with evidence that teams want it.

## Plan

### 1. Recruit five design partners

Target teams must:

- Have 5–30 software-team members.
- Use Jira and GitHub actively.
- Conduct regular stand-ups or delivery reviews.
- Experience fragmented meeting, task and code context.
- Allow measurement of the current status-gathering process.

### 2. Run a structured pilot

Week 0 baseline:

- Manager hours per week spent gathering status.
- Number of manual follow-up messages.
- Time from blocker creation to manager awareness.
- Requirements reopened because context was missing.
- Work items without clear ownership or acceptance criteria.

Weeks 1–4 with PulseOS:

- Weekly active managers/developers.
- Percentage of Today recommendations opened and acted upon.
- Approval acceptance/rejection/edit rates.
- Time saved in status preparation.
- Blocker detection time.
- Golden-loop completion rate.
- Agent success, retry and human-escalation rates.

### 3. Enforce a customer-evidence decision rule

- If users repeatedly use Today/Focus but not AI employees, lead with execution intelligence and keep workforce capability behind the scenes.
- If managers delegate goals repeatedly and approve outputs, lead with AI COO.
- If neither repeats weekly, stop adding features and interview churned/inactive users.

### 4. Build the YC narrative

The application should answer:

- **Problem:** Managers cannot see the true state of execution because decisions, tasks, code and QA live in different systems.
- **Solution:** PulseOS creates an evidence-linked operating layer that determines what matters and safely causes the next work to happen.
- **Wedge:** Manager Today + developer Focus across Jira and GitHub.
- **Expansion:** AI COO and governed AI employees operating through the same Work Graph.
- **Defensibility:** Historical execution graph, organization-specific decision context, evaluated workflows and cross-tool outcome data.

### 5. Prepare evidence assets

- Three-minute demo.
- One-minute product video.
- Five customer quotes with permission.
- Before/after workflow and time-saved metrics.
- Weekly usage and retention chart.
- Clear pricing hypothesis and signed pilot/LOI evidence.
- Honest architecture/security summary for technical diligence.

## Acceptance criteria

- Five real design partners onboarded.
- Three are active weekly for four consecutive weeks.
- Two provide paid-pilot intent or payment.
- At least 30% measured reduction in manager status/follow-up effort for successful pilots.
- At least one core flow is used repeatedly without the founder asking the team to use it.
- The product explanation is understood by 8 of 10 target users.
- The YC demo works live from a clean starting state.

## Risk

Do not count friendly praise, logins or one-time demos as traction. Repeated usage, workflow dependence, time saved and payment intent are the evidence.

---

# Execution order and schedule

The milestones are sequential because visual polish cannot compensate for an unreliable demo, and broad customer pilots should not start on a runtime that can duplicate external writes.

| Phase | Milestone | Suggested duration | Release gate |
|---|---|---:|---|
| 1 | M21 — Runtime Closure | 2 weeks | Concurrency, recovery and idempotency tests pass |
| 2 | M22 — Runtime Truth | 1.5 weeks | Real usage/cost/trace plus staging fault tests |
| 3 | M23 — One-Surface UX | 2 weeks | Role tasks pass usability script |
| 4 | M24 — Visual System | 1.5 weeks | Accessibility and visual-regression gates pass |
| 5 | M25 — Golden Path | 2 weeks | 20 consecutive staging demo successes |
| 6 | M26 — YC Evidence | 4 weeks minimum, overlapping after M25 | Retention, time-saving and payment evidence |

**Engineering build:** approximately 9 weeks for a focused small team.  
**Minimum validation window:** four additional weeks of real usage; it can begin with early design partners during Milestones 23–25.

# Score checkpoints

| Checkpoint | Reliability | Product | Visual | YC readiness |
|---|---:|---:|---:|---:|
| Current | 4.5 | 5.5 | 5 | 5 |
| After M21 | 7.5 | 5.5 | 5 | 5.5 |
| After M22 | 10 | 6 | 5 | 6 |
| After M23 | 10 | 8.5 | 6 | 6.5 |
| After M24 | 10 | 10 | 10 | 7 |
| After M25 | 10 | 10 | 10 | 8 |
| After M26 evidence gates | 10 | 10 | 10 | 10 |

# Non-negotiable exclusions

Until these milestones pass, do not build:

- Additional AI employee personas without a real executor.
- A visual no-code workflow builder.
- Autonomous production merge or deployment.
- Unrestricted shell access.
- Employee productivity scoring or surveillance metrics.
- Gamified fictional AI employees.
- A proprietary foundation model.
- More dashboard pages that bypass Today, Search or the Execution Thread.

# Definition of done for the complete plan

PulseOS reaches the intended bar only when all of the following are simultaneously true:

1. The architecture does not lose or duplicate work under tested production failures.
2. The interface makes the next important decision obvious within seconds.
3. The product has a distinctive execution-centered visual language.
4. The three-minute golden path runs reliably against real integrations.
5. Real teams repeatedly use it and demonstrate measurable value.

Anything short of these five conditions is progress—but it is not yet 10/10.
