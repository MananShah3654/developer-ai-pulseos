# Milestone 3 — Admin / Owner Command Center

Read `/docs/AGENT_PROTOCOL.md` first (process/rules — applies always).
Then read only these sections of `/docs/architecture.md` before starting:

- §33 Role-Aware UX — Admin / Owner — Command Center
- §39 Attention Inbox
- §40 Risk Engine
- §42 Team Workload
- §45 UI Principles

## Goal

The Owner's home screen answers 'what needs my decision, what's at risk, what's blocked' within a few seconds, using deterministic signals — no AI required yet.

## Scope — build this

- Command Center page: AI Decision Queue (placeholder until Milestone 5), Execution Health, Project Risk, Team Pulse, Attention Inbox sections per §33.
- Deterministic risk signal layer per §40 (due date, status, dependency, blocker age, workload — no AI, just rules) computed from Milestone 2 data.
- Attention Inbox with the three sections from §39: Needs Action / Waiting / FYI, deduplicated.
- Team Workload view per §42 using only meaningful signals (active items, blockers, due dates) — explicitly never keyboard/mouse/screen tracking.

## Explicitly out of scope for this milestone

- AI-generated explanations of risk (Milestone 5+/10) — deterministic signals only for now.
- Developer/QA/Product Owner UX (other milestones).

## Exit condition / acceptance criteria

Owner can open the Command Center against seeded data and correctly see which project is at risk, which items are blocked, and who is overloaded — all computed deterministically, matching the seed data's intended scenario.

## Relevant files (expected to be touched)

- /apps/web (Command Center page + components)
- /packages/domain (risk rule functions)

## Security considerations

Command Center must respect TenantContext scoping — an Owner only ever sees their own organization's health, never cross-org aggregation.

## Tests required

Unit tests for each deterministic risk rule against known seed-data fixtures.
