# Milestone 0 — Foundation

Read `/docs/AGENT_PROTOCOL.md` first (process/rules — applies always).
Then read only these sections of `/docs/architecture.md` before starting:

- §0 Instructions for Claude Code
- §5 Technology Stack
- §6 Data Architecture (repository-interface principle)
- §48 Repository Layout
- §60 CI/CD
- §61 Docker / Cloud Run
- §62 Environment Variables
- §63 Documentation

## Goal

A clean, agent-friendly project skeleton exists: correct repo layout, lint/typecheck/test/build wired up, Docker skeleton, and doc structure in place. No product features yet.

## Scope — build this

- Initialize the monorepo-style layout from §48 (`/apps/web`, `/packages/*`, `/workers/*`, `/docs`). If a simpler structure already exists in the repo, preserve it while keeping these boundaries.
- Next.js (App Router) + TypeScript + Tailwind + shadcn/ui scaffold in `/apps/web`.
- `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` all wired and passing (even with trivial/no tests yet).
- `Dockerfile` and `.dockerignore` per §61 (listens on `$PORT`, stateless, health endpoint).
- `.env.example` with categories from §62 (APP, FIREBASE, GOOGLE_CLOUD, FIRESTORE, CLOUD_STORAGE, PUBSUB, AI_PROVIDER, JIRA, GITHUB, OBSERVABILITY) — placeholders only.
- Empty stub files for the doc set in §63 so later milestones append instead of create.

## Explicitly out of scope for this milestone

- Any authentication, org/tenancy, or business logic (Milestone 1+).
- Actual GCP resource provisioning — env vars and Dockerfile only for now.

## Exit condition / acceptance criteria

Clean project foundation: `npm install && npm run dev` works from a fresh clone; lint/typecheck/test/build all pass on an empty/trivial codebase; Docker image builds.

## Relevant files (expected to be touched)

- /apps/web (scaffold)
- /packages/* (empty package boundaries)
- Dockerfile, .dockerignore
- .env.example
- /docs/*.md (stubs)

## Security considerations

None yet — no secrets or user data in this milestone. Still: make sure `.env.example` never has real values, and `.gitignore` excludes `.env.local`.

## Tests required

CI pipeline itself is the test here: lint/typecheck/test/build must all run clean in GitHub Actions (or chosen CI) per §60.
