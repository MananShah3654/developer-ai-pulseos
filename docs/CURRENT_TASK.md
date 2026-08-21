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

## Implement Now

Blocked pending two decisions (see the plan in the session, or ask):

1. Firebase/Firestore locally — emulator suite, or a real Firebase project?
2. Organization routing — path-scoped `/org/{slug}`, or session-pinned?

Once answered:

- Firestore repository implementations behind the existing interfaces
- Firebase token verification, session cookie, `resolveTenantContext()`
- Organization creation and invitation flows in `@pulseos/application`
- Auth pages and the base layout shell in `apps/web`
- Route-level cross-tenant isolation suite (the milestone exit criterion)
- `SecretStore` abstraction (§53) and deny-all `firestore.rules`

## Do Not Touch

- Projects, WorkItems, dashboards (Milestone 2)
- AI, Jira, GitHub (Milestones 5+)
- Production deployment

## Next

Milestone 2 — Core Work System.

---

Milestone 1 changes authentication, authorization and multi-tenancy, so they
require human approval before merge (AGENT_PROTOCOL.md, architecture §68).
