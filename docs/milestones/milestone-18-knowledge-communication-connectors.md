## Rules for every milestone

- Read `/docs/AGENT_PROTOCOL.md` first. Its process, approval, security, audit, tenant-isolation, and evidence rules always apply.
- Inspect `/docs/architecture.md` and locate the sections named in the milestone before coding. Do not assume section numbers; if a required design is absent, update the architecture first and keep the implementation consistent with it.
- Inspect the implementation and tests delivered by all earlier milestones on the current branch.
- Preserve the modular-monolith boundaries. Do not introduce microservices merely to represent individual AI employees.
- Internal PulseOS entities remain the source of truth. External tools are projections and execution targets.
- All external writes, code changes, messages, deployments, permission changes, and other consequential actions must pass through authorization, policy, approval, verification, and audit.
- Do not present a deterministic prompt chain as a multi-agent workforce. Agent identity, assignment, run state, outputs, cost, and verification must be persisted.
- All organization-scoped reads and writes must enforce tenant isolation.
- Update documentation, seed data, and the architecture diagram whenever a milestone introduces a new domain concept.

---
# Milestone 18 — Knowledge and Communication Connectors

Read `/docs/AGENT_PROTOCOL.md` first.

Then read the architecture areas covering:

- Integration providers and OAuth/token storage
- Work Graph, evidence, messages, meetings, and documents
- External actions, approvals, reconciliation, and connector health

## Goal

PulseOS can securely ingest and connect team knowledge from Confluence, Slack, Microsoft Teams, Loom, Outlook, and Gmail so users receive one contextual work view rather than six disconnected feeds.

## Scope — build this

- Generalize `IntegrationProvider` beyond Jira/GitHub without breaking existing integrations.
- Implement connectors in this order: Confluence, Slack, Teams, Loom, Outlook/Calendar, Gmail/Calendar.
- For each connector, provide OAuth/installation, secure token refresh, scoped sync, webhook/event ingestion where supported, reconciliation, cursor state, rate-limit handling, health, retry, and disconnect cleanup.
- Normalize pages, messages, threads, emails, recordings, transcripts, calendar events, participants, attachments, and source permissions into internal projections and Work Graph relations.
- Provide project/channel/mailbox/folder scope selection; do not ingest an entire tenant by default.
- Correlate imported knowledge to goals, requirements, WorkItems, commitments, code changes, and meetings using deterministic identifiers first and AI suggestions second.
- Deduplicate one real-world action across mentions, emails, Jira assignments, meeting commitments, and GitHub review requests.
- Initially make communication systems read-only. AI may draft replies/updates, but sending requires a separate approval-backed write action.
- Add connector setup, sync status, last successful sync, permission warnings, failures, and reconnect UX.

## Explicitly out of scope

- Replacing Slack, Teams, Outlook, Gmail, Confluence, or Loom user interfaces.
- Bulk historical ingestion without scope and retention controls.
- Autonomous email/chat sending.
- Training models on customer content.

## Exit condition / acceptance criteria

A seeded project connects at least one knowledge connector and one communication connector. PulseOS imports authorized content, relates it to an existing WorkItem, shows the evidence in Developer Focus and Company AI Search, handles a revoked token safely, and never exposes content outside the source user’s permissions.

## Relevant files (expected to be touched)

- `/packages/domain`
- `/packages/integrations`
- `/packages/database`
- `/packages/application`
- `/packages/events`
- `/packages/ai`
- `/workers/event-processing`
- `/apps/web`
- `/docs/architecture.md`

## Security considerations

- Use Secret Manager-backed encrypted token storage and least-privilege OAuth scopes.
- Preserve source ACLs and re-check access at query time.
- Defend against prompt injection and malicious attachments from imported content.
- Support tenant disconnect, token revocation, data deletion, and derived-index cleanup.
- Email/chat draft content must not be sent without explicit approval.

## Tests required

- Contract tests shared by all connector adapters.
- OAuth state/PKCE, token refresh, revoked-token, pagination, rate-limit, webhook-signature, and reconciliation tests.
- Permission tests proving source ACLs survive ingestion and retrieval.
- Integration test: external content → normalized projection → Work Graph relation → evidence-backed task/search result.
- Duplicate-event and out-of-order-event tests.

---

