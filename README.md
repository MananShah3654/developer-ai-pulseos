# PulseOS

Agentic AI company execution platform — connects work, people, meetings,
documents, Jira, GitHub and QA into one role-aware system.

> **Current state: Milestone 0 — Foundation.** Project skeleton only.
> No authentication, tenancy, or product features yet; those begin at
> [Milestone 1](docs/milestones/milestone-01-identity-and-tenancy.md).

## Requirements

- Node.js 22 (see [.nvmrc](.nvmrc))
- npm 10+

## Getting started

```bash
npm install
cp .env.example .env.local   # placeholders only; fill in locally
npm run dev                  # http://localhost:3000
```

Health endpoint: <http://localhost:3000/api/health>

## Scripts

| Command             | Description                       |
| ------------------- | --------------------------------- |
| `npm run dev`       | Run the web app in development    |
| `npm run build`     | Production build of the web app   |
| `npm start`         | Serve the production build        |
| `npm run lint`      | ESLint across every workspace     |
| `npm run typecheck` | `tsc --noEmit` in every workspace |
| `npm test`          | Vitest, whole repository          |
| `npm run format`    | Prettier write                    |

CI runs lint, typecheck, test, build, and a Docker image build on every push
and pull request — see [.github/workflows/ci.yml](.github/workflows/ci.yml).

## Layout

Modular monorepo using npm workspaces (architecture §48). Internal packages
are consumed as TypeScript source — there is no per-package build step.

```text
apps/web                     Next.js App Router application
packages/domain              Entities, value objects, state transitions
packages/application         Application services / orchestration
packages/database            Repository interfaces + Firestore implementations
packages/auth                Authentication, tenant context, RBAC
packages/ai                  Model abstraction, agent contract, tools
packages/events              Domain events, Pub/Sub abstraction
packages/storage             Cloud Storage abstraction
packages/ui                  Shared presentational components
packages/validation          Shared input validation schemas
packages/observability       Structured logging, correlation ids
packages/shared              Dependency-free cross-cutting primitives
packages/integrations/jira   Jira adapter
packages/integrations/github GitHub adapter
workers/*                    Background services (future Cloud Run services)
docs                         Architecture, milestones, implementation notes
```

Every package outside `apps/web` and `packages/shared` is currently an empty
boundary stub. The layering rule (architecture §47) is:

```text
UI → Route/Server Action → Auth → Tenant Context → Authorization
   → Application Service → Domain → Repository/Integration Port → Firestore/Jira/GitHub
```

React components must never call Firestore, Jira, or GitHub directly.

## Stack

Next.js 16 (App Router) · React 19 · TypeScript 6 · Tailwind CSS 4 ·
shadcn/ui · Vitest · ESLint 9 · Docker/Cloud Run · Firestore · Pub/Sub ·
Cloud Storage · Firebase Auth.

## Docker

```bash
docker build -t pulseos-web .
docker run --rm -p 8080:8080 -e PORT=8080 pulseos-web
```

The image is Cloud Run compatible: listens on `$PORT`, stateless, runs as a
non-root user, handles SIGTERM, and exposes `/api/health`.

## Local Firebase

Firestore and Firebase Auth run locally through the **Firebase Emulator
Suite** — no GCP project and no credentials are needed to develop or to run
the tests.

```bash
npm run emulators          # Firestore :8080, Auth :9099, UI :4000
npm run test:integration   # starts the emulators, runs the full suite
```

The emulators require a **Java runtime**; `npm test` does not, and integration
tests skip themselves when `FIRESTORE_EMULATOR_HOST` is unset.

Direct client access to Firestore is denied by
[firestore.rules](firestore.rules): all access goes through the server, which
uses the Admin SDK. See [docs/security.md](docs/security.md).

## Environment variables

[.env.example](.env.example) lists every expected variable, grouped by
category (architecture §62). It contains **placeholders only** — never commit
real values. `.env.local` is gitignored; production values come from Secret
Manager.

## Documentation

- [docs/architecture.md](docs/architecture.md) — product-level source of truth
- [docs/AGENT_PROTOCOL.md](docs/AGENT_PROTOCOL.md) — process rules for coding agents
- [docs/milestones/](docs/milestones/) — milestone-by-milestone build plan
- [docs/testing.md](docs/testing.md) · [docs/security.md](docs/security.md) ·
  [docs/gcp-deployment.md](docs/gcp-deployment.md) — implementation detail

## Contributing rules

Changes to authentication, authorization, multi-tenancy, OAuth, secrets,
external write permissions, database migrations, billing, agent autonomy
policy, or production deployment require human approval before merge
(architecture §68).
