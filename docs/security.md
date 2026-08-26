# Security

> **Status:** in progress — Milestone 1 establishes the security boundary.
> Hardened further in Milestone 12.
>
> Product-level source of truth remains [architecture.md](architecture.md);
> this file records how the requirements in §7, §9, §52 and §53 are actually
> implemented.

## Tenant isolation

Isolation is enforced in three layers, deliberately overlapping. Any one of
them failing should not be sufficient to leak data.

### 1. Tenant context is server-resolved

`TenantContext` (`@pulseos/domain`) carries `userId`, `organizationId`,
`membershipId` and `roles`. It is constructed only after a Firebase token has
been verified *and* an active membership has been loaded. An `organizationId`
arriving from the browser is an input to be checked, never proof of access
(§7).

### 2. Authorization checks tenancy before permission

`authorize(ctx, permission, resource?)` in `@pulseos/auth` compares
`resource.organizationId` against the context **before** evaluating the
permission. The order matters: failing with "missing permission" on a foreign
resource would confirm that the resource exists in another tenant. Both paths
return an identical client-visible error.

### 3. Repositories enforce it twice

Every tenant-scoped query carries a `where('organizationId', '==', ...)`
predicate, and every document loaded by id additionally passes through
`assertTenantOwned()`. The second check exists so that a forgotten predicate
cannot leak a document that was fetched anyway.

### Pre-context lookups

Some lookups necessarily run before a context exists. They are the audit
surface for tenancy, are marked `@precontext` in
`packages/database/src/repositories/ports.ts`, and each carries a written
justification:

| Lookup | Why it cannot require a context |
| --- | --- |
| `users.findByAuthUid` / `findByEmail` | Identity lookup at sign-in; users are not tenant-owned (§8) |
| `users.create` | First sign-in, before any membership exists |
| `organizations.findBySlug` | Resolves a URL slug so membership can then be checked; grants nothing |
| `organizations.createWithOwner` | Creating an organization necessarily precedes membership in it |
| `memberships.findByUserAndOrganization` | This lookup *is* the proof of access, so it cannot require one |
| `memberships.listByUser` | Powers the organization switcher |
| `memberships.create` | Used by org creation and invitation acceptance |
| `invitations.findByTokenHash` / `save` | The invitee is by definition not yet a member |

## Sessions

The browser signs in with Firebase and receives an ID token. That token is
posted once to `POST /api/auth/session`, which exchanges it for an httpOnly
session cookie. The ID token is never persisted anywhere the browser can read
it back, and no other route accepts one.

- An ID token older than five minutes is refused for exchange, so a token
  captured earlier cannot be upgraded into a long-lived session.
- Both `verifyIdToken` and `verifySessionCookie` pass `checkRevoked`, so a
  revoked session or a disabled account stops working immediately.
- The cookie is `httpOnly`, `sameSite=lax`, `secure` outside development.
  `lax` is required for invitation links to work on top-level navigation while
  still blocking cross-site form posts.

Identity is never derived from a request body, a client-controlled header, or
a query parameter.

## Tenant enumeration

Every "you cannot get into this organization" outcome returns an **identical**
response — same status, same error code, same message — whether the
organization does not exist, the caller has no user record, or the caller is
simply not a member. A difference in any of those would turn the route into an
oracle for discovering which organizations exist. A route-level test asserts
the two responses are byte-identical.

A suspended membership is deliberately distinguishable, because only a former
member can reach that state and it tells them nothing they did not know.

## Authorization

Permissions, never role comparisons (§9). The role → permission matrix in
`@pulseos/auth` is the only place a `Role` is inspected; an ESLint rule
(`no-restricted-syntax`) rejects direct role comparisons everywhere else, so
the convention is enforced mechanically rather than by review.

`authorize()` throws `AUTHORIZATION_ERROR` rather than returning `false`, so a
forgotten return value cannot silently allow an action. `can()` exists for UI
affordances only and must never be the enforcement point.

The `CLIENT` role deliberately cannot read the member list or any integration
data — it is externally facing (§2.6).

## Firestore access

Direct client access to Firestore is denied entirely
([firestore.rules](../firestore.rules)): every read and write goes through the
server using the Admin SDK, which bypasses rules. A browser holding a valid
Firebase ID token must not be able to reach tenant data directly, because that
path would skip the authorization layer.

`@pulseos/database` must therefore only ever be imported by server-side code.

## Error handling

`AppError` (`@pulseos/shared`) separates `message` (specific, for logs) from
`userMessage` (safe to display). `toPublicJSON()` emits only the category, an
optional code, and the user message — never details, cause, or stack (§49).

## Secret handling

No secrets exist in the repository. [.env.example](../.env.example) contains
placeholders only, `.env.local` is gitignored, and `.gitignore` additionally
excludes `*.pem`, `*.key` and `service-account*.json`.

Only `NEXT_PUBLIC_*` variables reach the browser, so a secret cannot be
exposed by prefix accident. In production, credentials come from Secret
Manager via the `SecretStore` abstraction (§53); on Cloud Run, Firestore uses
the attached service account through Application Default Credentials, and no
key file is read from disk.

Against the local emulator no credentials are used at all — the Admin SDK
initializes without them when `FIRESTORE_EMULATOR_HOST` is set.

## Invitations

- Only a **hash** of the invitation token is stored. The raw token exists once,
  in the invitation email — a database read is not enough to accept someone
  else's invitation.
- Acceptance additionally requires the accepting account's email to match the
  invited address, so a leaked link alone cannot join an organization.
- Expiry is derived from `expiresAt` rather than stored as a status, so a
  failed cleanup job cannot leave a stale invitation acceptable.

## Not yet implemented

Tracked, not forgotten:

- Rate limiting (§52)
- Email delivery for invitations — the acceptance link is currently returned
  in the API response instead of being emailed, which is a visible gap, not a
  silent one. It must be replaced before any real deployment.
- Audit logging of important writes (§24)
- OAuth state validation and webhook signature validation (Milestones 6–7)
- Upload MIME/size validation (Milestone 8)
