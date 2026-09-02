## Rules for every milestone

- Read `/docs/AGENT_PROTOCOL.md` first. Its process, approval, security, audit, tenant-isolation, and evidence rules always apply.
- Inspect `/docs/architecture.md` and locate the sections named in the milestone before coding. Do not assume section numbers; if a required design is absent, update the architecture first and keep the implementation consistent with it.
- Inspect the implementation and tests delivered by all earlier milestones on the current branch.
- Preserve the modular-monolith boundaries. Do not introduce microservices merely to represent individual AI employees.
- Internal PulseOS entities remain the source of truth. External tools are projections and execution targets.
- All external writes, code changes, messages, deployments, permission changes, and other consequential actions must pass through authorization, policy, approval, verification, and audit.
- Do not present a deterministic prompt chain as a multi-agent workforce. Agent identity, assignment, run state, outputs, cost, and verification must be persisted.
- All organization-scoped reads and writes must enforce tenant isolation.
- Update documentation, seed data, and the architecture diagram whenever a milestone introduces a new domain concept.

---
# Milestone 19 — AI Workforce and AI COO Workspace

Read `/docs/AGENT_PROTOCOL.md` first.

Then read the architecture areas covering:

- AI employees and skills
- Goals, plans, assignments, durable runs, approvals, and escalations
- Work Graph and role-based UX
- Usage, cost, and audit visibility

## Goal

Founders and managers can configure and supervise AI employees from one understandable workspace, while developers and QA users see only the assignments, evidence, and approvals relevant to them.

## Scope — build this

- Add `/org/[slug]/workforce` with human and clearly labelled AI workforce views.
- Add “Hire AI Employee” as a configuration workflow: choose role/template, objective, instructions, skills, tools, knowledge scope, permissions, approval rules, budget, triggers, runtime/model, test task, and activation.
- Add AI employee profiles showing version, status, manager, capabilities, permissions, assignments, current runs, history, cost, success/failure, human feedback, approvals/rejections, and audit trail.
- Add AI COO view showing active goals, proposed plans, delegated tasks, dependencies, blocked/failed agents, waiting approvals, escalations, budgets, and verified outcomes.
- Add controls to approve/edit/reject plans, pause/resume/retire employees, cancel runs, change budgets, and inspect evidence.
- Add Developer/QA assignment views showing why the work matters, linked requirement and evidence, current agent activity, expected completion proof, and actions requiring the human’s decision.
- Add a Universal Work Inbox that deduplicates Jira tasks, GitHub reviews, QA failures, meeting commitments, messages/emails, agent escalations, and approvals into outcome-oriented items.
- Make AI status explicit: Proposed, Waiting Approval, Queued, Running, Blocked, Verifying, Completed, Failed, Cancelled.
- Meet accessibility, responsive layout, empty/loading/error, and large-list performance requirements.

## Explicitly out of scope

- Gamified fictional employees or misleading human-like presence.
- Hidden autonomous action.
- Human HR decisions or personnel scoring.
- A visual no-code workflow builder.

## Exit condition / acceptance criteria

An organization admin can configure and activate an AI QA Engineer, assign it through an approved AI COO plan, monitor its durable run, inspect cost and evidence, handle an escalation, and pause it. A developer sees the related task context without access to admin-only workforce configuration.

## Relevant files (expected to be touched)

- `/apps/web`
- `/packages/application`
- `/packages/auth`
- `/packages/ai`
- `/packages/observability`
- `/docs/architecture.md`

## Security considerations

- UI controls are not authorization boundaries; every server action re-authorizes.
- Clearly display the effective permissions and approval boundary before activation.
- Redact secrets, private prompts, inaccessible evidence, and sensitive logs.
- Prevent UI actions from assigning permissions the actor cannot delegate.

## Tests required

- Component tests for hiring/configuration, lifecycle controls, status, cost, evidence, and error states.
- Authorization tests for admin, manager, developer, QA, and viewer roles.
- End-to-end test: configure employee → test task → activate → approved assignment → run → escalation → verification → pause.
- Accessibility tests for core workforce, plan, run, and approval flows.

---

