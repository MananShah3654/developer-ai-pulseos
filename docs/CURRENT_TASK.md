# Current Task

## Module

Milestone 1 — Identity & Tenancy

## Goal

A user can sign up, create or join an organization, and every server-side
call is authorized against a real tenant context.

## Already Done

Milestone 0 — Foundation (complete):

- npm workspace monorepo, §48 package boundaries
- Next.js app, `/api/health`, Docker image, CI pipeline
- lint / typecheck / test / build all green

Milestone 1, tasks 1–4 (pure layers, no infrastructure required):

- `@pulseos/shared` — `AppError` and the §49 error categories
- `@pulseos/domain` — `Organization`, `User`, `Membership`, `Invitation`,
  `Role`, `TenantContext`, with state transitions and invariants
- `@pulseos/auth` — permission vocabulary, role → permission matrix,
  `authorize(ctx, permission, resource?)`, `assertTenantOwned()`
- `@pulseos/database` — repository interfaces plus in-memory implementations
  and the repository-level tenant-isolation suite
- `@pulseos/database` — Firestore implementations behind those interfaces,
  the Firebase emulator setup, deny-all `firestore.rules`, and emulator-backed
  integration tests

## Implement Now

Decided: Firebase runs locally through the **emulator suite** — no GCP project
and no credentials needed for development or CI.

Still open: **organization routing** — path-scoped `/org/{slug}` or
session-pinned active org? This shapes the web layer only.

Next:

- Firebase token verification, session cookie, `resolveTenantContext()`
- Organization creation and invitation flows in `@pulseos/application`
- Auth pages and the base layout shell in `apps/web` (needs the routing answer)
- Route-level cross-tenant isolation suite (the milestone exit criterion)
- `SecretStore` abstraction (§53)

## Do Not Touch

- Projects, WorkItems, dashboards (Milestone 2)
- AI, Jira, GitHub (Milestones 5+)
- Production deployment

## Next

Milestone 2 — Core Work System.

---

Milestone 1 changes authentication, authorization and multi-tenancy, so they
require human approval before merge (AGENT_PROTOCOL.md, architecture §68).
