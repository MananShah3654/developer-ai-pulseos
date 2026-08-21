# Milestone 2 — Core Work System

Read `/docs/AGENT_PROTOCOL.md` first (process/rules — applies always).
Then read only these sections of `/docs/architecture.md` before starting:

- §10 Core Domain Model (Department, Project, ProjectMember, WorkItem*, Requirement, Release)
- §11 WorkItem — Central Execution Entity
- §12 Requirements & Evidence
- §14 Firestore Collections (projects, workItems, requirements, releases)
- §45 UI Principles
- §46 Main Navigation Architecture
- §59 Demo Data

## Goal

Projects and WorkItems exist as first-class internal entities (not Jira-shaped), with basic status transitions, and Owner vs Developer see visibly different, role-appropriate dashboards using the same underlying data.

## Scope — build this

- `Project`, `ProjectMember`, `WorkItem` (exact shape from §11 — internal entity, not derived from Jira), `Requirement`, `Release` domain models + Firestore repos.
- Basic WorkItem status transitions (BACKLOG → TODO → IN_PROGRESS → ... → DONE) enforced server-side, not just in the UI.
- Role-aware navigation shell (§46): different sidebar per role even though this milestone doesn't build the full dashboards yet.
- Seed/demo data per §59 (Acme Software org, Payment Platform project, the 6 demo users, a handful of seeded WorkItems in different states).

## Explicitly out of scope for this milestone

- Command Center, Focus Cockpit, QA workspace content (Milestones 3, 4, 11).
- AI anything.
- Jira/GitHub linkage — WorkItem.externalLinks field can exist in the schema but stays empty.

## Exit condition / acceptance criteria

Owner and Developer log in and see different, working dashboards (even if simple) built from the same seeded WorkItem data. Status transitions are enforced server-side and rejected if invalid.

## Relevant files (expected to be touched)

- /packages/domain (Project, WorkItem, Requirement, Release)
- /packages/database (repos)
- /apps/web (project pages, basic dashboards)
- seed script

## Security considerations

Every WorkItem/Project query still goes through TenantContext + authorize() from Milestone 1 — this milestone must not bypass that layer for convenience.

## Tests required

Unit tests for WorkItem status-transition rules. Integration test that a Developer-role user cannot see another org's seeded project.
