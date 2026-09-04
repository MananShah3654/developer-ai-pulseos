# Runbook: A Compromised or Misbehaving Connector

Scope: Jira/GitHub (§26/§28), Confluence/Slack (§79) — any
`IntegrationAccount`.

## Symptoms

- Unexpected writes appearing in an external system (a Jira issue, a
  pull request) that don't correspond to a real `Approval` in
  `GET /api/org/[slug]/approvals`.
- A `ConnectorSyncState` (§79) repeatedly `ERROR` with an auth-shaped
  message (`invalid_auth`, `token_revoked`).
- A webhook delivery from an unexpected source hitting
  `/api/webhooks/github` or `/api/webhooks/slack`.

## Immediate containment

1. **Disconnect the account**: `disconnectIntegration`/
   `disconnectKnowledgeConnector` (§79) clears `accessTokenRef`/
   `refreshTokenRef` on the `IntegrationAccount` and sets
   `status: 'DISCONNECTED'` — real, immediate, stops any further use of
   the stored token reference by this system. It does **not** revoke the
   token on the provider's side (Jira/GitHub/Slack) — do that in the
   provider's own admin console at the same time; this system has no API
   for that.
2. **Rotate the webhook secret** (`GITHUB_WEBHOOK_SECRET`/
   `SLACK_SIGNING_SECRET`) if the compromise could include webhook
   forgery — every delivery is signature-verified (§29/§79,
   `verifyGitHubWebhookSignature`/`verifySlackWebhookSignature`, both
   real cryptographic checks), so an attacker without the secret cannot
   forge a delivery even with a stolen OAuth token.
3. **Check the audit trail**: `GET /api/org/[slug]/agent-jobs` and the
   `AuditLogEntry` collection (§24, append-only, never edited) show every
   write this system itself made — cross-reference against what actually
   changed in the external system to find anything that didn't originate
   here (a real sign of compromise vs. this system's own legitimate
   activity).

## Recover

- Re-connect with a fresh token once the provider-side credential is
  rotated. `KnowledgeItem`s/`PullRequestSnapshot`s already ingested are
  kept (§79) — they're this system's own record of what it saw, not a
  live connection that needs re-validating.
- If a real write was made using a compromised token (not this system's
  own approved action), the target `WorkItem`/PR/issue needs manual
  cleanup in the external system directly — this system's own audit log
  cannot undo an external write, only prove whether it initiated it.

## Prevent

- Every real external write already goes through the identical
  `Approval`/`classifyAction` path regardless of connector (§22) — a
  compromised token can make *unauthorized* calls to the external
  provider's API directly (outside this system entirely), but cannot use
  this system's own write path to bypass approval, since the token alone
  doesn't grant the attacker a session in this system.
