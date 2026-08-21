# Milestone 10 — Risk + Focus Intelligence

Read `/docs/AGENT_PROTOCOL.md` first (process/rules — applies always).
Then read only these sections of `/docs/architecture.md` before starting:

- §40 Risk Engine
- §41 Developer Priority Engine
- §30 Delivery Signals
- §39 Attention Inbox

## Goal

Deterministic rules (built in Milestones 3-4 as placeholders) now consume real GitHub/Jira/commitment data, and AI explains — but never invents — the risk state.

## Scope — build this

- Wire the delivery-signal rules from §30 for real: IN_PROGRESS + due soon + no GitHub activity → AT_RISK; PR open + checks passed + review pending past threshold → REVIEW_WAITING; PR merged + still IN_PROGRESS → SUGGEST_READY_FOR_QA; READY_FOR_QA + no QA owner → QA_ASSIGNMENT_NEEDED; BLOCKED past age threshold → ESCALATION_NEEDED.
- Commitment monitoring: compare `Commitment.dueAt`/status against actual WorkItem/GitHub state, flag overdue commitments with no corresponding progress.
- AI explanation layer on top of the deterministic signals (§40 — 'never claim certainty beyond available data'); the rule engine computes facts, AI only narrates them.
- Attention Inbox (built as UI shell in Milestone 3) now populated by real signals instead of seed placeholders, with dedup logic exercised for real.

## Explicitly out of scope for this milestone

- New UI surfaces — this milestone is about making Milestones 3/4/9's placeholders real, not building new screens.

## Exit condition / acceptance criteria

Given the seeded demo scenario plus real GitHub webhook activity from Milestone 7, the Command Center and Focus Cockpit correctly reflect AT_RISK/REVIEW_WAITING/ESCALATION_NEEDED states that match the actual underlying data, with AI explanations that are traceable to specific facts (not generic language).

## Relevant files (expected to be touched)

- /packages/domain (risk rules, now consuming GitHub/Jira/Commitment data)
- /packages/ai (risk explanation prompt)

## Security considerations

No new attack surface — reuses existing TenantContext-scoped data access from prior milestones.

## Tests required

Unit tests for each delivery-signal rule against fixtures combining WorkItem + PR + Commitment states. Regression tests against the Milestone 3/4 fixtures to confirm they still pass with real data wired in.
