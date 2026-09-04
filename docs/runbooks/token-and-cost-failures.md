# Runbook: Model/Token Failures and Runaway Cost

Scope: `AIModelProvider` calls (§19) across every orchestrator, and the
request-count budgets that bound them (§74, §81).

## Symptoms

- An `AgentRun` ends `FAILED` with a model-provider error message.
- `askAi`/`proposeGoalPlan`/`proposeBugFromQaReport`/coding-plan
  proposals fail immediately, every time, for one organization.
- Usage (`GET /api/org/[slug]/usage`, §54) shows a sudden spike in
  `AgentRun` count or `toolCalls` for one employee or organization.

## Diagnose

1. Check `AGENT_RUN.errorMessage` — a real `AppError.from(error).message`
   from the provider call, not a generic string.
2. Check `AIModelProvider` selection: `ANTHROPIC_API_KEY` unset means
   `MockAIModelProvider` runs (deterministic, never fails on quota/rate
   limits) — a failure here is almost always a bug in the calling code's
   prompt/schema, not a real provider outage. If `ANTHROPIC_API_KEY` is
   set, the failure is real-provider-shaped (rate limit, invalid
   request, timeout).
3. Check `getOrganizationBudget`/`AgentDefinition.budget` — a job stuck
   `QUEUED` with no error at all (not `FAILED`) is a budget hard-stop,
   not a token failure; see the dead-letters runbook for that path.

## Recover

- **A real provider outage or rate limit**: wrap the provider with
  `FallbackAIModelProvider` (§81) — it degrades to the mock (fully
  schema-validated, same safety guarantees) on failure and logs the
  reason via `onFallback`. This is real code, not aspirational; wiring
  it into `getAIModelProvider()`'s selection is the concrete fix once a
  real outage is observed.
- **Runaway cost**: token-level cost is not currently tracked per call
  (§54's own open gap — only `generateText` returns `inputTokens`/
  `outputTokens`; `generateStructured`, which most orchestrators use,
  does not). The only real, enforced lever today is request-count
  budgets: lower `AgentDefinition.budget.maxRequestsPerDay` for the
  employee in question, or set an `OrganizationBudget.maxRequestsPerMonth`
  hard cap (§81) — both take effect on the *next* `runWorkerOnce` poll,
  not retroactively.
- **A single bad prompt/schema causing every call to fail**: this is a
  real regression the evaluation suite (§81,
  `packages/ai/src/__tests__/evaluation/`) is meant to catch before it
  reaches production — run it (`npm test`) against the exact prompt/
  schema change before deploying.

## Prevent

- Every real model call already goes through `classifyAction` before any
  write follows it (§22) — a token/cost failure never bypasses policy,
  it just stops the answer from being produced at all. There is no
  degraded-safety path to guard against here, only availability.
