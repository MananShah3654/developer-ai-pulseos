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
# Milestone 20 — Evaluation, Observability, Budgets, and Production Governance

Read `/docs/AGENT_PROTOCOL.md` first.

Then read the architecture areas covering:

- Observability and audit
- AI evaluations and model/runtime selection
- Security, policy, approval, budgets, and tenant isolation
- Connectors, durable jobs, coding runtime, and incident handling

## Goal

PulseOS can prove whether its AI employees are accurate, safe, cost-effective, reliable, and useful before the product is described as production-ready or as an AI COO.

## Scope — build this

- Implement structured logs, traces, metrics, correlation IDs, dashboards, and alerts across HTTP requests, connectors, goals, assignments, jobs, model calls, tool calls, approvals, coding sessions, and external writes.
- Track latency, queue age, retries, failures, connector health, token use, model cost, tool cost, approval rate, rejection rate, rework, verification success, and time saved.
- Build a versioned evaluation framework and an initial dataset of at least 30–50 representative scenarios covering planning, skill selection, evidence grounding, duplicate prevention, bug extraction, tool use, coding, verification, and refusal/escalation.
- Add deterministic assertions plus scored evaluation dimensions: factual grounding, correct tool/agent choice, permission compliance, completeness, cost, and outcome verification.
- Run regression evaluations in CI when prompts, schemas, models, tools, permissions, or orchestrators change.
- Add organization, employee, goal, skill, model, connector, daily, and monthly budgets with warning, throttle, pause, and hard-stop behavior.
- Add rate limits for authentication, AI, uploads, webhooks, search, and external actions.
- Add model routing/fallback with logged reasons, compatible schemas, budgets, and no silent weakening of safety.
- Add prompt-injection tests, malicious-file controls, malware scanning boundary, secret redaction, and dependency/security review.
- Add operational runbooks for failed queues, dead letters, token failures, runaway cost, compromised connector, coding-runtime incident, and data deletion.
- Create a production-readiness report generated from real system evidence, not manually checked boxes.

## Explicitly out of scope

- Claiming universal benchmark superiority from the initial dataset.
- Removing human approvals to improve completion metrics.
- Automatic breaking dependency upgrades.
- Self-modifying production prompts, permissions, or policies without review.

## Exit condition / acceptance criteria

CI blocks a deliberately regressed planner or unsafe tool-selection change; a configured budget stops an over-budget run; dashboards trace one goal from request through agents/tools/approval/verification; an operator can diagnose and recover a failed job using documented runbooks; and the production-readiness report shows measurable pass/fail evidence.

## Relevant files (expected to be touched)

- `/packages/observability`
- `/packages/ai`
- `/packages/auth`
- `/packages/events`
- `/packages/database`
- `/packages/integrations`
- `/workers`
- `/apps/web`
- CI configuration
- `/docs/runbooks`
- `/docs/architecture.md`

## Security considerations

- Telemetry must never contain credentials, raw secrets, unrestricted prompts, or inaccessible customer content.
- Evaluation fixtures must be synthetic or properly sanitized.
- Budget and rate-limit enforcement must occur server-side and fail safely.
- Model fallback must preserve data-residency, tenant, policy, and tool restrictions.
- Security alerts and incident controls require strict operator authorization.

## Tests required

- Unit tests for metrics, redaction, budget enforcement, rate limits, fallback, and evaluation scoring.
- Integration tests for trace correlation, alert generation, hard-stop budgets, and connector/job failure visibility.
- CI regression suite with 30–50 versioned scenarios and explicit thresholds.
- Security tests for prompt injection, tool escalation, secret leakage, malicious uploads, replay, and cross-tenant access.
- Load test for the expected MVP concurrency and queue volume.

---

