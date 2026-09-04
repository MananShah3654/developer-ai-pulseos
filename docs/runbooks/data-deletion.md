# Runbook: Data Deletion

Scope: removing an organization's data on request (GDPR/customer
offboarding), and the narrower per-connector case (§79's own "support
tenant disconnect, token revocation, data deletion" requirement).

## What "delete" means in this system today

Every entity in this codebase is tenant-scoped by `organizationId` (§7)
and stored in Firestore collections named throughout `docs/architecture.md`
(§14 and every milestone section since). There is **no single "delete an
organization" API today** — this is a real, honest gap, not a silent
one. Deletion is currently a manual, collection-by-collection operation
an operator performs directly against Firestore, guided by the
collection list below.

## Full organization deletion (manual, today)

1. Confirm the request is authorized (an org `OWNER`, or a legal/support
   request with equivalent authority) — deletion is irreversible.
2. Delete every document where `organizationId` matches, across (see
   `docs/architecture.md`'s own §14 and each subsequent milestone's
   "Data shape" section for the authoritative, current list; this
   runbook names the categories, not a field-by-field schema that would
   drift):
   - Identity/tenancy: `organizations`, `memberships`, `invitations`,
     the `organizationSlugs` lock document.
   - Work system: `projects`, `projectMembers`, `workItems`,
     `requirements`, `releases`.
   - AI: `agentRuns`, `approvals`, `auditLog`.
   - Integrations: `integrationAccounts`, `jiraProjectMappings`,
     `jiraIssueSnapshots`, `githubRepositories`, `githubEvents`,
     `pullRequestSnapshots`.
   - Documents/meetings: `documents`, `documentExtractions`, `meetings`,
     `commitments`.
   - AI workforce (§74-§79): `agentDefinitions`, `skillDefinitions`,
     `goals`, `taskPlans`, `escalations`, `agentJobs`, `codingRuns`,
     `workRelations`, `testRuns`, `outcomes`, `knowledgeItems`,
     `connectorSyncStates`.
   - Governance (§81): `organizationBudgets`.
   - Object storage: everything under this org's prefix in
     `GcsObjectStorage`/`LocalDiskObjectStorage` (uploaded documents,
     meeting recordings, coding-run artifacts).
3. Revoke every connected integration's token on the *provider's* side
   too (see the compromised-connector runbook) — deleting this system's
   own copy of a token reference does not revoke it upstream.
4. Confirm via a fresh `GET` against a few of the deleted collections
   (any tenant-scoped read for that `organizationId` should now return
   empty/404) before considering the deletion complete.

## Per-connector data deletion (a narrower, real case)

`disconnectKnowledgeConnector`/`disconnectIntegration` (§79/§6) already
clear the stored token — real, immediate, API-driven. Already-ingested
`KnowledgeItem`s/`PullRequestSnapshot`s are deliberately *kept* on
disconnect (§79's own design: "evidence kept, syncing stopped") because
they're this system's own evidence trail, not a live external
connection. If the deletion request specifically covers that ingested
content too, delete the relevant `knowledgeItems` documents by
`integrationAccountId` — a real, bounded subset of the full-organization
list above.

## Explicitly not automated

A self-service "delete my organization" button, a background job that
performs the collection sweep above, and object-storage prefix deletion
tooling are all real, valuable follow-ups this milestone does not build
— the manual procedure above is what exists today, named honestly rather
than assumed automated.
