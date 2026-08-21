# Milestone 5 — AI Foundation

Read `/docs/AGENT_PROTOCOL.md` first (process/rules — applies always).
Then read only these sections of `/docs/architecture.md` before starting:

- §17 AI Architecture
- §18 Agent Execution Contract
- §19 AI Model Abstraction
- §20 Structured AI Output
- §21 Agent Tools
- §22 Action Policy Engine
- §23 Approval Model
- §24 Audit Architecture
- §25 Agent Run Tracking
- §56 AI Context Strategy
- §57 Prompt Management

## Goal

A working, policy-gated AI orchestrator exists with read-only tools, full audit trail, and the approval mechanism — before any tool is allowed to write anywhere external. This is the riskiest milestone; go slow.

## Scope — build this

- `AIModelProvider` abstraction (§19) with one configured default provider.
- Central orchestrator (not a swarm) per §17 — logical modules are fine, no separate services needed yet.
- Agent execution contract enforced in code, not just prompted: OBSERVE → UNDERSTAND → PLAN → AUTHORIZE → POLICY CHECK → APPROVAL IF REQUIRED → EXECUTE → VERIFY → AUDIT → FOLLOW UP.
- Read-only tool set only, exactly as listed in §21's Milestone-5 subset: project.list, project.get, work.list, work.get, work.search, work.createProposal (proposal only — no write), team.getWorkload, risk.list.
- Action Policy Engine (§22) with the three modes (SUGGEST/ASSISTED/AUTONOMOUS) and the auto-allowed/approval-required/forbidden lists — even though nothing forbidden or approval-gated is reachable yet, wire the policy layer now so Milestone 6 plugs into it rather than bolting it on.
- `Approval` and `AuditLog` entities (§23, §24) and `AgentRun`/`AgentStep`/`AgentAction` tracking (§25) — fully working even though no write actions exist yet, so every AI query is already auditable.
- Structured output via Zod for any actionable AI output (§20) — never parse free-form prose for anything downstream code will act on.
- Layered context retrieval (§56) — never dump the whole org into a prompt.
- Versioned prompt modules (§57) recorded on `AgentRun`.

## Explicitly out of scope for this milestone

- Any external write (Jira, GitHub) — Milestones 6-7.
- Meeting/document extraction (Milestones 8-9).
- Vector DB / semantic search infra — not justified yet per non-goals.

## Exit condition / acceptance criteria

A user can ask the AI a read-only question ('what's blocked?', 'who's overloaded?') and get a correct, evidence-grounded answer, with a full AgentRun/AuditLog trail showing every tool call, and the Action Policy Engine correctly reachable (even if untested end-to-end until Milestone 6 adds a real write action).

## Relevant files (expected to be touched)

- /packages/ai (orchestrator, tools, prompts, providers)
- /packages/domain (AgentRun, AgentAction, Approval, AuditLog)

## Security considerations

No tool gives the model arbitrary HTTP access. No secret ever enters a prompt. Every tool call is authorized against TenantContext before execution, same as any other server action.

## Tests required

Unit tests for the Action Policy Engine's allow/require-approval/forbid classification. Integration test that a read-only tool call produces a correct AgentRun + AuditLog entry.
