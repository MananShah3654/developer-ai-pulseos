# Milestone 1 — Identity & Tenancy

Read `/docs/AGENT_PROTOCOL.md` first (process/rules — applies always).
Then read only these sections of `/docs/architecture.md` before starting:

- §7 Multi-Tenancy
- §8 Authentication & Membership
- §9 RBAC
- §10 Core Domain Model (Organization, User, Membership, Invitation only)
- §14 Firestore Collections (organizations, users, memberships, invitations)
- §47 API / Service Layers
- §49 Error Handling
- §52 Security Requirements
- §53 Integration Secret Storage

## Goal

A user can sign up, create or join an organization, and every server-side call is authorized against a real tenant context. This is the foundation every later milestone depends on — get it right here, not later.

## Scope — build this

- Firebase Authentication: email/password + Google sign-in.
- `Organization`, `User`, `Membership`, `Invitation` domain entities and Firestore repository implementations behind interfaces (never raw Firestore calls in business logic).
- `TenantContext` type (§7) resolved server-side on every request — never trust a client-supplied `organizationId`.
- Permission-based RBAC per §9: implement `authorize(ctx, permission, resource?)`, not scattered `role === X` checks. Define the initial permission set from §9's examples.
- Organization creation (creator becomes OWNER) and invitation-based membership (invite by email, accept → Membership with assigned role).
- Normalized error categories from §49 (AUTHENTICATION_ERROR, AUTHORIZATION_ERROR, VALIDATION_ERROR, NOT_FOUND, CONFLICT).

## Explicitly out of scope for this milestone

- Projects, WorkItems, dashboards (Milestone 2).
- AI chat, Jira, GitHub (Milestones 5+).
- Full navigation UI beyond a base layout shell.

## Exit condition / acceptance criteria

Cross-tenant access tests pass: a user from Org A cannot read or write Org B's data via any API path, verified by an automated test, not manual inspection. A second invited user lands in the same org with a restricted role and a permission-gated action correctly fails for them.

## Relevant files (expected to be touched)

- /packages/auth
- /packages/domain (Organization, User, Membership, Invitation, Role)
- /packages/database (Firestore repos)
- /apps/web (auth pages, base layout)

## Security considerations

This milestone IS the security boundary for the whole product. Requires human approval before merge per AGENT_PROTOCOL.md. Firebase token validation server-side, no client-supplied organizationId trusted, secrets via the `SecretStore` abstraction (§53) even though nothing sensitive is stored yet.

## Tests required

Unit tests for the permission engine and tenant-isolation helpers (required by architecture §58). Integration test simulating a cross-org access attempt and asserting rejection.
