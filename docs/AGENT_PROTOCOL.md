# Agent Protocol (read once, applies to every milestone)

This file is the standing process for any coding agent working in this
repo. Read it once per session alongside the specific milestone file
you've been given from `/docs/milestones/`. Full architectural detail
lives in `/docs/architecture.md` — this file is process, not architecture.

## Before touching code

1. Inspect the repository — don't assume prior state.
2. Read the assigned milestone file completely.
3. Identify what already exists vs. what's missing.
4. Preserve working code; don't rewrite sections "while you're in there."
5. Write a short implementation plan and stop for review before large
   changes, unless explicitly told to proceed automatically.
6. Work milestone by milestone. Do not attempt the entire platform, or
   even a whole milestone's full breadth, in one uncontrolled change.
7. Prefer a working vertical slice over broad unfinished functionality.

## For every implementation task, identify first

- affected domain entities
- permission requirements
- APIs/tools required
- event(s) emitted
- audit requirements
- UI states (including error and loading states)
- failure states
- tests required

## Task protocol

1. **Inspect** — relevant files, existing types/services/tests, reusable
   components.
2. **Plan** — return a concise plan before large changes.
3. **Implement** — keep the change scoped to the current task.
4. **Verify** — run `npm run lint`, `npm run typecheck`, `npm test`,
   `npm run build` (or repo-specific equivalents).
5. **Self-review** for: tenant isolation, authorization, secrets, error
   handling, race conditions, idempotency, TypeScript safety, tests, UX
   states.
6. **Report** — what changed, files changed, tests run, known
   limitations, next recommended task.

## Hard rules — must not

- invent API credentials
- commit secrets
- disable auth to make tests pass
- weaken tenant checks
- bypass approval logic
- silently replace a real integration with fake data (use a clearly
  labeled mock/demo adapter instead when credentials are unavailable)
- perform production deployment without explicit authorization
- merge production code automatically
- delete data outside explicit task scope
- introduce new infrastructure without justification
- add a new package when an existing dependency already solves it

## Should

- reuse existing architecture
- make small, reviewable commits
- add tests with every feature
- update `/docs` when architecture changes
- preserve backward compatibility where reasonable
- explain assumptions explicitly rather than silently picking one

## Human approval required before merging changes to

authentication, authorization, multi-tenancy, OAuth, secrets, external
write permissions, production deployment, database migrations,
destructive operations, billing, agent autonomy policy.

## Definition of done (applies to every task in every milestone)

A feature is not done because the UI renders. It's done when:

- acceptance criteria pass
- authorization is enforced
- tenant isolation is preserved
- input validation exists
- error state and loading state exist
- audit entry exists if the action is audit-worthy
- tests exist and pass
- lint/typecheck/build pass
- `/docs` updated if architecture changed
- no secret or security regression introduced

## MVP non-goals (do not build, in any milestone, unless a milestone file explicitly says otherwise)

GKE/Kubernetes, full microservice decomposition, Temporal, dedicated
vector database, Pinecone, Redis (unless a real need appears), native
mobile app, WhatsApp/Teams/Slack integration, payroll, HR platform,
accounting, full CRM, full marketing suite, autonomous production
deployments, autonomous code merging, employee surveillance
(keyboard/mouse/screen/webcam tracking or arbitrary productivity scores).
