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
# Milestone 17 — Unified Work Graph

Read `/docs/AGENT_PROTOCOL.md` first.

Then read the architecture areas covering:

- Domain entities and internal source of truth
- Requirements, evidence, meetings, commitments, WorkItems, Jira, GitHub, QA, and releases
- Search/retrieval and tenant isolation

## Goal

PulseOS connects a company decision to the requirement, planned work, responsible human/AI employee, code change, test evidence, release, and business outcome through a queryable provenance graph.

## Scope — build this

- Add first-class entities where absent: `BusinessGoal`, `Decision`, `Message`, `Build`, `TestRun`, `Deployment`, `Incident`, and `Outcome`.
- Add a general `WorkRelation` model with source, relationship type, target, organization, project, provenance, confidence, validity period, and creator.
- Define an allowlisted relationship vocabulary such as DECIDED, REQUIRES, CREATED, BLOCKS, ASSIGNED_TO, IMPLEMENTED_BY, VERIFIED_BY, DEPLOYED_AS, CAUSED, and DELIVERED_BY.
- Backfill relations from existing meetings, evidence, requirements, WorkItems, Jira snapshots, GitHub PRs, QA bugs, approvals, releases, agents, skills, and goals.
- Add graph traversal/query services for “why,” “what changed,” “who owns this,” “what is blocked,” and “what evidence proves completion.”
- Add provenance/confidence display and prevent inferred relations from appearing as confirmed facts.
- Add relation deduplication, invalidation, and reconciliation when external projections change.
- Upgrade Company AI Search and task context views to use the graph and return evidence links.
- Keep the first implementation in the existing database abstraction unless measured requirements justify a graph database.

## Explicitly out of scope

- Replacing every existing aggregate with generic graph nodes.
- Introducing a graph database without a demonstrated query/performance need.
- Inferring personnel performance or sensitive employee conclusions.

## Exit condition / acceptance criteria

From one seeded task, a user can traverse: meeting decision → requirement → WorkItem/Jira issue → assigned human or AI employee → GitHub PR → QA test/bug → release/outcome. Every edge shows its source and confidence, and deleting or revoking source access removes the corresponding visibility.

## Relevant files (expected to be touched)

- `/packages/domain`
- `/packages/database`
- `/packages/application`
- `/packages/ai`
- `/packages/integrations`
- `/apps/web`
- `/docs/architecture.md`

## Security considerations

- Authorization applies to every node and edge during traversal, not only the starting entity.
- Do not leak titles, counts, snippets, or existence of inaccessible records.
- Preserve retention/deletion requirements through derived relations and search indexes.
- Clearly distinguish human-confirmed, system-derived, and AI-inferred relations.

## Tests required

- Unit tests for allowed relation types, validation, deduplication, confidence, and invalidation.
- Tenant and project authorization tests for multi-hop traversal.
- Integration tests for backfill and incremental relation creation from existing workflows.
- End-to-end test for decision → requirement → code → QA → release evidence traversal.

---

