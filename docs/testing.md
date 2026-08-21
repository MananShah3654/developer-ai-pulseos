# Testing

> **Status:** stub — not yet implemented.
> **Filled in by:** Milestone 0, extended by every later milestone.
>
> Created in Milestone 0 so later milestones append to a known file instead
> of inventing a new one. Product-level source of truth remains
> [architecture.md](architecture.md); this file holds implementation detail.

## Tooling

- Runner: **Vitest** (`npm test` from the repository root).
- Config: [vitest.config.mts](../vitest.config.mts) — discovers
  `{apps,packages,workers}/**/*.{test,spec}.{ts,tsx}`.
- Environment: `node`. A browser/DOM environment will be added when the
  first component test needs it.

## Current coverage (Milestone 0)

Only toolchain-canary tests exist — there is no product behaviour to test yet:

- `packages/shared` — health report construction.
- `apps/web` — `GET /api/health` returns an uncached `ok` report and leaks no
  tenant, user, or secret fields.

## Planned layers (§58)

### Unit

Permission engine, tenant isolation helpers, risk rules, priority engine,
action policy, duplicate candidate logic, domain state transitions.

### Integration

Firestore repositories, storage abstraction, Jira adapter, GitHub adapter,
webhook validation, approval execution. Emulators/mocks where appropriate.

### E2E

The core MVP scenario: login → organization → project → meeting upload →
extraction → review → approve → Jira issue → developer view → GitHub event →
QA → manager dashboard.
