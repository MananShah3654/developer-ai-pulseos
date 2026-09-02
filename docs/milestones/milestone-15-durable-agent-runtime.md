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
# Milestone 15 — Durable Agent Runtime

Read `/docs/AGENT_PROTOCOL.md` first.

Then read the architecture areas covering:

- Events and workers
- Agent runs and assignments
- Approval resumption
- Idempotency, audit, and failure handling
- Deployment topology and observability

## Goal

AI assignments execute outside HTTP requests through a durable, recoverable runtime with checkpoints, retries, cancellation, scheduling, and dead-letter handling.

## Scope — build this

- Add persistent `AgentJob`, `TaskRun`, `RunAttempt`, `Checkpoint`, `ToolInvocation`, and `DeadLetterRecord` models.
- Implement a queue/provider abstraction and one production adapter appropriate to the existing Google Cloud deployment, such as Cloud Tasks or Pub/Sub.
- Move long document, meeting, AI, and delegated-task processing out of request handlers.
- Implement leasing, heartbeat, timeout, cancellation, retry with backoff, dead-lettering, and safe resume after worker restarts.
- Support waiting states for human approval and resumption from the last durable checkpoint.
- Add idempotency keys for external writes and tool calls.
- Enforce organization, employee, model, tool, concurrency, token, and monetary budgets before and during execution.
- Add event-triggered and scheduled triggers with explicit ownership and pause controls.
- Surface job state, retry reason, checkpoint, approval wait, and failure evidence in the existing audit/run views.
- Add correlation IDs across request, goal, assignment, run, tool call, external action, and audit event.

## Explicitly out of scope

- General-purpose workflow visual builder.
- Arbitrary user-supplied code execution.
- Coding workspace implementation.
- Kafka/Kubernetes unless already required by the current deployment.

## Exit condition / acceptance criteria

A long-running seeded assignment continues after the initiating HTTP request ends, survives a worker restart, pauses for approval, resumes exactly once after approval, retries a transient failure, and produces one verified/audited external result without duplication.

## Relevant files (expected to be touched)

- `/packages/domain`
- `/packages/database`
- `/packages/events`
- `/packages/application`
- `/packages/observability`
- `/workers/event-processing`
- `/apps/web`
- Infrastructure/configuration files
- `/docs/architecture.md`

## Security considerations

- Queue messages carry opaque identifiers, not secrets or entire sensitive documents.
- Workers re-authorize at execution time; enqueue-time permission is insufficient.
- Signed callbacks and webhook/event authenticity must be verified.
- Logs and dead-letter payloads must redact secrets and sensitive content.
- Cancellation must revoke temporary execution authority where possible.

## Tests required

- Unit tests for state transitions, retry policy, timeout, cancellation, checkpoints, and budgets.
- Integration tests for crash/restart recovery, approval pause/resume, idempotent redelivery, and dead-letter routing.
- Concurrency test preventing double execution under competing workers.
- End-to-end test proving an asynchronous upload/analysis flow completes after the request returns.

---

