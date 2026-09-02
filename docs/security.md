# Security

> **Status:** in progress — Milestone 1 establishes the security boundary.
> Milestone 12 (hardening) is underway: a full §52 checklist walk found two
> real gaps — OAuth "connect" CSRF and an unvalidated sign-in redirect —
> both fixed and tested below, plus rate limiting (previously entirely
> missing) and compile-time `server-only` guards on `@pulseos/auth`/
> `@pulseos/database`. Not yet done: full E2E automation in CI, Cloud Run
> deploy verification, and the production Secret Manager-backed
> `SecretStore` (see "Not yet implemented").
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

`@pulseos/database` must therefore only ever be imported by server-side code
— enforced at compile time, not just by convention: both `@pulseos/database`
and `@pulseos/auth` import `server-only` at the top of their `index.ts`, so
an accidental import from a `'use client'` component fails the build
immediately instead of relying on the Admin SDK's Node built-ins to fail the
browser bundle incidentally (Milestone 12).

## OAuth "connect" CSRF protection

The Jira and GitHub OAuth flows (`jira/connect`, `jira/callback`,
`github/connect`, `github/callback`) each have one fixed, globally-
registered callback URL rather than a per-organization one — the org slug
has to travel through the OAuth `state` parameter for the callback to know
which org to link.

Passing the slug alone as `state` (Milestones 6–7's original approach) is
not CSRF protection — it is public and guessable. An attacker can start
their own authorization, then trick a legitimately-authorized victim (who
already has `jira.write`/`organization.manage` on their own org) into
visiting the callback URL with the attacker's `code`/`installation_id` and
`state=<victim-org-slug>`. The victim's own session completes the exchange,
silently linking the **attacker's** external account to the **victim's**
organization — "the caller's session still needs permission" defends
against unauthorized *access*, not this account-linking CSRF, which
specifically exploits a legitimately-permissioned victim.

Fixed in Milestone 12 (`apps/web/src/server/oauth-state.ts`): `state` now
carries a random nonce, generated and stored in an httpOnly, `sameSite=lax`
cookie the moment the flow starts (`beginOAuthState`), and verified against
that cookie on callback (`consumeOAuthState`) — single-use, 10-minute
expiry. Only the browser that actually initiated a given attempt holds the
matching cookie, so a forged or replayed `state` is rejected before
anything is written. Tested as an attack in
`apps/web/src/server/__tests__/oauth-state.test.ts`.

## Rate limiting

Previously entirely absent (§52). Milestone 12 adds a fixed-window counter
(`RateLimiter`, `@pulseos/database`) keyed per-organization-per-category,
with a real Firestore-backed implementation (correct across every Cloud Run
instance, since the count lives in one shared, transactionally-locked
document) and a single-process in-memory one for local development and
tests — the same real-adapter/local-adapter split every other integration
in this codebase already uses.

Applied via `enforceRateLimit(ctx, category)`
(`apps/web/src/server/rate-limit.ts`) to every AI-triggered external action
(ask-AI, QA report/suggest, Jira propose, document/meeting upload, approval
decisions — 20/minute per organization) and the core write endpoints (work
items, projects, invitations — 60/minute per organization). Exceeding the
limit returns `429 RATE_LIMITED`. Not yet applied to every remaining write
route in the app — the categories above were prioritized as the ones that
cost real money (LLM tokens) or mutate external systems, per the milestone's
own scope; extending coverage to the rest is a straightforward follow-up
using the same helper.

## Open redirect

`GET /sign-in?next=<path>` used to hand the client-supplied `next` value
straight to `router.push` after authentication, with no validation that it
stayed same-origin — a crafted link (`?next=https://evil.example` or
`?next=//evil.example`) could redirect a freshly-authenticated user off-site
immediately after sign-in. Fixed in Milestone 12 (`safeNextPath` in
`apps/web/src/app/sign-in/page.tsx`): `next` is only honored when it starts
with a single `/` and not `//`, otherwise it falls back to `/`.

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

- **Production `SecretStore`.** `EnvSecretStore` only reads from the
  environment and refuses writes by design (§53) — a Secret-Manager-backed
  implementation is required before a real Jira OAuth token exchange can
  persist its result.
- **Email delivery for invitations** — the acceptance link is currently
  returned in the API response instead of being emailed, which is a visible
  gap, not a silent one. It must be replaced before any real deployment.
- **Rate limiting on the remaining write endpoints.** Milestone 12 covers
  AI-triggered actions and the core work/project/invitation writes (see
  "Rate limiting" above); the rest of the write surface still has none.
- **Idempotency of synchronous document/meeting processing.** `POST
  .../documents` and `POST .../meetings` extract and propose work
  synchronously within the request (no deployed worker yet, §55) with no
  idempotency key — a client-side retry of the same upload request would
  create a second `DocumentExtraction`/set of proposals. Lower risk today
  because nothing re-delivers this call automatically (unlike the GitHub
  webhook, which is deliveryId-keyed and already idempotent), but a real
  gap if this ever moves to an at-least-once worker queue.
- **`ActionMode` (SUGGEST/ASSISTED/AUTONOMOUS) is not configurable
  per-organization.** `classifyAction` implements §22's fixed policy table
  only.
