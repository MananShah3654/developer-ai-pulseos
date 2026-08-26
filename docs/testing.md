# Testing

> **Status:** in progress — established in Milestone 0, extended by every
> later milestone.

## Tooling

- Runner: **Vitest** (`npm test` from the repository root).
- Config: [vitest.config.mts](../vitest.config.mts) — discovers
  `{apps,packages,workers}/**/*.{test,spec}.{ts,tsx}`.
- Environment: `node`. A browser/DOM environment will be added when the first
  component test needs it.

## Commands

| Command | What it runs |
| --- | --- |
| `npm test` | Everything that needs no infrastructure. Integration tests skip. |
| `npm run test:integration` | Starts the Firebase emulators, then runs the full suite including integration tests. |
| `npm run emulators` | Starts the emulators on their own, for local development. |

`npm run test:integration` requires a **Java runtime** — the Firestore and Auth
emulators run on the JVM. Without it the emulator fails to start; `npm test`
is unaffected.

## Unit tests

Pure logic, no infrastructure. Currently covering:

- `@pulseos/shared` — `AppError` category/status mapping, and that
  `toPublicJSON()` never emits details, cause, or the internal message.
- `@pulseos/domain` — organization slug validation and reserved slugs,
  membership transitions including the last-active-owner guard, invitation
  acceptance including email mismatch, expiry, reuse, and revocation.
- `@pulseos/auth` — the permission engine: every role against every
  permission, cross-tenant denial, and that denial never names the other
  tenant.
- `@pulseos/database` — the tenant-isolation suite against the in-memory
  repositories.
- `apps/web` — `GET /api/health` returns an uncached `ok` report and leaks no
  tenant, user, or secret fields.

## Integration tests

Named `*.integration.test.ts`. They run against the **Firebase emulator
suite**, never against a real project, and skip themselves when
`FIRESTORE_EMULATOR_HOST` is unset so that `npm test` stays green on a machine
without Java.

The skip is loud: the suite prints a warning naming what was not verified. An
unset emulator host means the Firestore layer was not exercised by that run —
do not read a green `npm test` as covering it.

Currently covering `@pulseos/database` against Firestore: `createWithOwner`
atomicity, slug uniqueness under the transaction lock document, cross-tenant
rejection on read and write, `Date` ↔ `Timestamp` round-tripping, and
duplicate protection.

Each test clears the emulator through its REST endpoint first, so tests do not
depend on execution order.

## Planned layers (§58)

### Unit

Risk rules, priority engine, action policy, duplicate candidate logic, and the
remaining domain state transitions, as those features land.

### Integration

Storage abstraction, Jira adapter, GitHub adapter, webhook validation,
approval execution.

### E2E

The core MVP scenario: login → organization → project → meeting upload →
extraction → review → approve → Jira issue → developer view → GitHub event →
QA → manager dashboard.

## Conventions

- Domain factories take `now: Date` rather than reading the clock, so time is
  an input and transitions are deterministic.
- Tests assert on behaviour a user or attacker could observe, not on internal
  call shapes.
- Security-relevant tests state the threat in the test name, so a failure
  reads as a vulnerability rather than a broken assertion.
