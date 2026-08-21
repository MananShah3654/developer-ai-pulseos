# Milestone 4 — Developer Focus Cockpit

Read `/docs/AGENT_PROTOCOL.md` first (process/rules — applies always).
Then read only these sections of `/docs/architecture.md` before starting:

- §34 Developer UX — Focus Cockpit
- §41 Developer Priority Engine
- §30 Delivery Signals (placeholder version — no GitHub data yet)
- §45 UI Principles

## Goal

A developer opens the app and immediately knows what to work on first and why — no board-hunting required.

## Scope — build this

- Focus Cockpit page: Current Focus, Ordered Day, Work Memory, Relevant Requirement, Meeting Evidence (placeholder), Code Signals (placeholder), PR/Review State (placeholder), My AI Teammate (placeholder) per §34.
- Priority engine per §41: explainable `WorkRecommendation { workItemId, rank, reasons[] }` — never an opaque score.
- 'Why this first?' UI showing the actual reasons array, not a black-box number.

## Explicitly out of scope for this milestone

- Real GitHub PR/CI signals (Milestone 7) — leave clearly-labeled placeholders.
- AI teammate chat functionality (Milestone 5).

## Exit condition / acceptance criteria

A developer with multiple seeded WorkItems sees a single, correctly-ranked #1 focus item with a human-readable reasons list that matches the seed scenario's intent (e.g. critical + due today + blocking QA outranks a low-priority backlog item).

## Relevant files (expected to be touched)

- /apps/web (Focus Cockpit page)
- /packages/domain (priority engine)

## Security considerations

Priority engine only operates on WorkItems the developer is authorized to see within their org — no leakage of other users' assignments beyond what team-workload views already permit.

## Tests required

Unit tests for the priority engine's ranking logic against fixture WorkItems with known expected ordering.
