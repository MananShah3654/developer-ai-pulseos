# Milestone 12 — Production Hardening

Read `/docs/AGENT_PROTOCOL.md` first (process/rules — applies always).
Then read only these sections of `/docs/architecture.md` before starting:

- §51 Observability
- §52 Security Requirements
- §53 Integration Secret Storage (production review)
- §54 Usage Tracking
- §55 Cost Controls
- §58 Testing Strategy (full pass)
- §60 CI/CD
- §61 Docker / Cloud Run
- §63 Documentation
- §71 Long-Term Architecture Direction

## Goal

The vertical slice built across Milestones 0-11 is made production-worthy: secure, observable, tested end-to-end, deployable, and documented — not new features.

## Scope — build this

- Full security review against the §52 checklist across every milestone's write paths.
- Structured logging per §51's field list, with a final check that no secret has ever been logged anywhere in the codebase.
- Rate limiting on write endpoints and AI-triggered external actions.
- Retry/idempotency review across all webhook and Pub/Sub consumers (not just the ones explicitly called out in earlier milestones).
- Usage tracking per §54 (AI requests, tokens, agent runs, meeting minutes, documents, storage) — no billing implementation required.
- Full E2E test suite covering the §58 core scenario end-to-end automatically (not manually).
- CI/CD pipeline finalized per §60, Cloud Run deployment verified, production deploy remains an explicit, human-authorized step (never automatic).
- All `/docs/*.md` files from §63 brought up to date with what was actually built (not just what was planned).

## Explicitly out of scope for this milestone

- Any new product feature — this milestone is hardening only.
- Anything from the MVP non-goals list in AGENT_PROTOCOL.md.

## Exit condition / acceptance criteria

The full §58 E2E scenario (login → org → project → meeting upload → extraction → approval → Jira issue → developer sees task → GitHub event updates it → QA receives it → manager dashboard reflects it) passes automatically in CI, deploys to Cloud Run via the pipeline, and a security review turns up no open items from §52.

## Relevant files (expected to be touched)

- Cross-cutting — touches most packages for hardening, not new features
- /docs/*.md (final pass)

## Security considerations

This milestone is itself the security gate. Requires human approval before merge/deploy per AGENT_PROTOCOL.md, same as Milestone 1.

## Tests required

Full E2E suite automated in CI. Security checklist walked item-by-item with evidence, not just asserted.
