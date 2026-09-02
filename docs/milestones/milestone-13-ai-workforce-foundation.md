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
# Milestone 13 — AI Workforce Foundation

Read `/docs/AGENT_PROTOCOL.md` first.

Then read the architecture areas covering:

- Agent lifecycle and audit
- Authorization, policy, and approval
- Organization membership and tenant isolation
- Integration/tool boundaries
- Requirements and evidence

## Goal

PulseOS can define, version, activate, pause, and retire governed AI employees and reusable skills. This milestone creates the real domain foundation; it does not simulate employees with hard-coded prompt names.

## Scope — build this

- Add persistent `AgentDefinition` and versioned instructions/configuration.
- Add persistent `SkillDefinition` with version, input/output schemas, required connectors, risk category, approval policy, cost estimate, and evaluation status.
- Add agent-to-skill, agent-to-tool, knowledge-scope, permission, budget, trigger, and manager relationships.
- Support lifecycle states: Draft, Testing, Active, Paused, and Retired.
- Add application services and APIs to create, edit, validate, activate, pause, and retire an AI employee.
- Seed initial templates: Product Owner, Delivery Manager, Developer Support, QA, Meeting Analyst, Jira Operations, and Release Readiness.
- Validate that an agent cannot activate unless every assigned skill, permission, connector dependency, budget, and model/runtime configuration is valid.
- Record immutable audit events for lifecycle and configuration changes.
- Provide a minimal admin-facing configuration view sufficient to create and inspect definitions; the complete workforce UX belongs to Milestone 19.

## Explicitly out of scope

- Goal decomposition and delegation.
- Autonomous execution.
- Coding sandbox.
- Marketplace for third-party agents or skills.
- Human hiring, termination, compensation, or employment decisions.

## Exit condition / acceptance criteria

An organization administrator can create an “AI QA Engineer,” assign approved QA and Jira bug-proposal skills, limit its knowledge and budget, activate it, and later pause it. A non-admin cannot perform those operations. Every change is tenant-scoped, versioned, and auditable.

## Relevant files (expected to be touched)

- `/packages/domain`
- `/packages/database`
- `/packages/application`
- `/packages/auth`
- `/packages/ai`
- `/apps/web`
- `/docs/architecture.md`

## Security considerations

- Deny activation when permissions exceed the actor’s own delegable permissions.
- Never store provider secrets inside agent or skill records.
- Treat instructions, tool bindings, and knowledge scopes as security-sensitive versioned configuration.
- Prevent cross-tenant agent, skill, run, and connector references.
- Use explicit allowlists for tools and knowledge collections.

## Tests required

- Unit tests for agent/skill schemas, lifecycle transitions, versioning, budgets, and activation validation.
- Authorization tests for admin/member boundaries and privilege delegation.
- Repository isolation tests proving organizations cannot read or bind each other’s definitions.
- Integration test: create definition → assign skill/permissions/budget → activate → pause → audit history.

---

