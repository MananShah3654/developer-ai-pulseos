# Milestone 6 — Jira

Read `/docs/AGENT_PROTOCOL.md` first (process/rules — applies always).
Then read only these sections of `/docs/architecture.md` before starting:

- §26 Jira Integration
- §27 Duplicate Detection
- §22 Action Policy Engine (now exercised for real)
- §23 Approval Model (now exercised for real)
- §49 Error Handling
- §50 Idempotency
- §53 Integration Secret Storage

## Goal

The first real external write path, fully policy-gated: AI can propose Jira work, a human approves, and the write actually happens exactly once.

## Scope — build this

- Jira Cloud OAuth connection flow, organization-to-Jira-project mapping.
- `JiraService` interface exactly as in §26 (search, get, create, update, assign, comment, transition) — the LLM only ever calls these typed methods, never raw HTTP.
- Encrypted token storage via the `SecretStore` abstraction from Milestone 1/§53, with refresh handling.
- Duplicate detection (§27) before any create: search internal WorkItems + mapped Jira project, surface possible matches, let the user choose update-existing vs. create-new. Deterministic keyword/title similarity is enough for V1 — no vector DB.
- Wire `jira.createIssue`/`updateIssue`/`assignIssue` etc. through the Action Policy Engine from Milestone 5: create/assign/reprioritize/reschedule require approval; search/read/summarize are auto-allowed; delete is forbidden entirely.
- Idempotent write execution (§50) — an approval executed twice (e.g. due to retry) must not create a duplicate Jira issue.

## Explicitly out of scope for this milestone

- GitHub (Milestone 7) — Jira/GitHub correlation comes in Milestone 7, not here.
- Meeting/document-sourced proposals (Milestones 8-9) — this milestone can be exercised via the AI chat proposal flow from Milestone 5, or manual proposal creation.

## Exit condition / acceptance criteria

A proposed Jira issue creation goes through: AI proposes → duplicate check → approval required → human approves → Jira issue actually created in a connected (or mocked) Jira instance → AuditLog shows the full chain → retrying the approval action does not create a second issue.

## Relevant files (expected to be touched)

- /packages/integrations/jira
- /packages/ai (jira tools)
- /packages/domain (Approval executed against JiraIssueSnapshot)

## Security considerations

Requires human approval before merge (external write permissions, per AGENT_PROTOCOL.md). OAuth tokens encrypted at rest, never logged, never sent to the model. Webhook/callback endpoints (if used for OAuth) validate state.

## Tests required

Integration tests against a mocked Jira adapter for create/update/assign. Test that a duplicate approval-execution is idempotent. Unit test for duplicate-detection candidate scoring.
