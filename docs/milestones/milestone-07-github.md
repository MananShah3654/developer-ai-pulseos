# Milestone 7 — GitHub

Read `/docs/AGENT_PROTOCOL.md` first (process/rules — applies always).
Then read only these sections of `/docs/architecture.md` before starting:

- §28 GitHub Integration
- §29 Jira ↔ GitHub Correlation
- §16 Event Architecture
- §50 Idempotency

## Goal

GitHub activity (PRs, commits, reviews, checks) flows in via webhook and automatically correlates with existing WorkItems/Jira issues.

## Scope — build this

- GitHub App installation flow (not personal access tokens) per §28.
- `GitHubService` interface exactly as in §28.
- Webhook endpoint `/api/webhooks/github` with signature verification (never process an unverified payload).
- Correlation logic (§29): Jira key in branch name / commit message / PR title-body → persisted as `ExternalLink`; AI-assisted suggestion only when the match is ambiguous, with the deterministic match always tried first.
- Relevant Pub/Sub events from §16 (github.pr.opened/updated/merged) emitted for downstream consumers (Milestone 10's risk engine will consume these later).

## Explicitly out of scope for this milestone

- Delivery-signal risk rules that consume this data (Milestone 10) — this milestone only needs to correctly ingest and correlate, not yet compute AT_RISK/REVIEW_WAITING states.

## Exit condition / acceptance criteria

Opening a PR with a Jira key in its title against a connected repo correctly creates an `ExternalLink` to the matching WorkItem/JiraIssue, visible on the task, without duplicate links on webhook redelivery.

## Relevant files (expected to be touched)

- /packages/integrations/github
- /apps/web/app/api/webhooks/github

## Security considerations

Webhook signature verification is mandatory before processing any payload. GitHub App private key stored via `SecretStore`, never logged. Idempotent event processing so webhook retries can't double-create links or events.

## Tests required

Integration test with a mocked signed webhook payload verifying correct correlation. Test that redelivering the same webhook event is a no-op the second time.
