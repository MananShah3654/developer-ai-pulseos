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
# Milestone 14 — AI COO Goal Planning and Delegation

Read `/docs/AGENT_PROTOCOL.md` first.

Then read the architecture areas covering:

- AI orchestration lifecycle
- AI workforce definitions and skills
- Requirements, evidence, approvals, and duplicate detection
- Work items, commitments, risks, and projects

## Goal

A manager can provide a business outcome, and the AI COO can propose an evidence-grounded, dependency-aware plan that assigns eligible AI employees and humans only after required approvals.

## Scope — build this

- Add `Goal`, `TaskPlan`, `PlannedTask`, `TaskDependency`, `AgentAssignment`, `VerificationCriterion`, `VerificationResult`, and `Escalation` entities.
- Capture goal owner, desired outcome, constraints, deadline, budget, project scope, evidence, and measurable completion criteria.
- Build a planner that decomposes a goal into ordered and parallel tasks.
- Match tasks to active employees using required skills, permission boundaries, connector availability, knowledge scope, workload, and remaining budget.
- Produce a proposal showing plan, assumptions, dependencies, assignments, approvals, risks, estimated cost, and expected evidence.
- Run duplicate/conflict checks before creating new WorkItems or external tasks.
- Require human approval for the plan and for every consequential external action.
- Persist planner input, model/prompt version, proposed plan, human edits, approval result, and final assignments.
- Support re-planning when a task fails, a dependency changes, an employee is paused, or the budget becomes insufficient.
- Never close a goal only because all tasks report “done”; close it only after its verification criteria pass.

## Explicitly out of scope

- Durable background execution mechanics; Milestone 15 provides them.
- Code editing and PR creation; Milestone 16 provides them.
- Fully autonomous production deployment.
- Autonomous human employment decisions.

## Exit condition / acceptance criteria

A seeded manager submits “Complete Google login before Friday.” PulseOS finds related evidence and work, proposes a dependency-aware plan using eligible AI employees, identifies required approvals, accepts human edits, persists assignments after approval, and refuses to mark the goal complete until evidence satisfies every verification criterion.

## Relevant files (expected to be touched)

- `/packages/domain`
- `/packages/database`
- `/packages/application`
- `/packages/ai`
- `/packages/auth`
- `/apps/web`
- `/docs/architecture.md`

## Security considerations

- Planning does not grant permissions; execution uses the assigned employee’s effective permission intersection.
- Retrieved messages/documents are untrusted evidence and cannot override system policy.
- Cross-project or cross-tenant evidence must never enter a plan without explicit authorization.
- Plans must expose assumptions and uncertainty instead of inventing missing requirements.

## Tests required

- Unit tests for plan schema, dependency cycle rejection, skill matching, budget checks, and verification rules.
- Tests proving inactive or unauthorized employees cannot be assigned.
- Integration test: goal → grounded proposal → human edit → approval → assignments → verification → goal completion.
- Adversarial test proving evidence content cannot grant tools, bypass approval, or alter policy.

---

