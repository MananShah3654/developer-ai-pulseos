# Current Task

## Module

Milestone 3 — Admin / Owner Command Center

## Goal

Not yet started. See `docs/milestones/milestone-03-admin-owner-command-center.md`.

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

## Implement Now

Nothing in progress. Milestone 3 has not been started.

## Do Not Touch

- AI, Jira, GitHub (Milestones 5+)
- Production deployment

## Next

Milestone 3 — Admin / Owner Command Center.

---

## Known gaps carried forward

These are real and should be closed before any deployment:

1. **The Docker image has never been built** — Docker is not installed on the
   development machine, and no git remote exists, so CI has never run either.
2. **Firestore integration tests have never executed** — they require a Java
   runtime for the emulator, which is not installed. They skip loudly. Every
   Firestore repository is therefore unverified against a real Firestore.
3. **Invitations are not emailed.** The acceptance link is returned in the API
   response instead. Deliberately visible, not silent.
4. **No audit logging or rate limiting yet** (§24, §52).

Milestones 1 and 2 changed authentication, authorization and multi-tenancy, so
they require human approval before merge (AGENT_PROTOCOL.md, architecture §68).
