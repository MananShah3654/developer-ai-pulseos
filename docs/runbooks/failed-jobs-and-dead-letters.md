# Runbook: Failed Queues, Dead Letters, and Stuck Jobs

Scope: `AgentJob` (§76, durable agent-job runtime) — the queue behind
`plannedTask.execute` and `codingAssignment.execute`.

## Symptoms

- A `TaskPlan`'s task never leaves `QUEUED`/`RUNNING` in the Workforce
  employee's "Current runs and history" panel.
- `GET /api/org/[slug]/agent-jobs` shows a job stuck `RUNNING` well past
  its expected duration, or `DEAD_LETTERED`.
- A `CodingRun` stays `PENDING`/`PROVISIONING` indefinitely.

## Diagnose

1. Fetch the job: `GET /api/org/[slug]/agent-jobs` (lists all; filter by
   `status` client-side today — no server-side status filter on this
   route yet). Note `status`, `attempts`, `leaseOwner`, `leaseExpiresAt`,
   `errorMessage`, `checkpoints`.
2. Read `errorMessage` on the most recent `attempts` entry — it's the
   real exception message from the executor (`AppError.from(error).message`,
   §76), not a generic failure string.
3. Check `checkpoints` — `plannedTask.execute`/`codingAssignment.execute`
   both checkpoint after each real phase (§76/§77's own doc comments list
   them). The last checkpoint reached tells you exactly where it stopped.

## Recover

- **`QUEUED` with a future `scheduledAt`**: this is a real, working
  exponential backoff after a retryable failure (§76,
  `BASE_BACKOFF_MS = 30_000`, doubling per attempt) — not stuck. Wait for
  `scheduledAt`, or watch `errorMessage` to see if the same failure
  repeats.
- **`RUNNING` with an expired `leaseExpiresAt`**: this is the exact
  "survives a worker restart" scenario §76's own test proves — the next
  `runWorkerOnce` call reclaims it automatically. If nothing is calling
  `runWorkerOnce` (e.g. `POST /api/workers/agent-jobs` isn't receiving
  pushes because Cloud Tasks isn't configured, §76's own known gap),
  that's the real root cause, not the job itself.
- **`DEAD_LETTERED`**: permanent — `maxAttempts` was reached, or the
  failure was non-retryable (bad payload, illegal state transition).
  There is no "requeue" API today; the real fix is enqueueing a fresh job
  with a new `idempotencyKey` once the underlying cause (see
  `errorMessage`) is fixed. Do not reuse the dead-lettered job's id.
- **`WAITING_APPROVAL` with no visible `Approval`**: check
  `GET /api/org/[slug]/approvals` for the `approvalId` on the job. If the
  approval was rejected, the job stays `WAITING_APPROVAL` forever —
  §76/§77's own documented limitation (`decideApproval`'s `REJECT` branch
  never calls `resumeAgentJobForContext`). The real recovery today is
  manual: cancel the job (`cancelAgentJobForContext`, `goal.manage`) and
  start a fresh assignment.

## Prevent

- A daily per-employee budget (`AgentDefinition.budget.maxRequestsPerDay`,
  §74) and a monthly organization budget (`OrganizationBudget`, §81) both
  stop new leases before they start — check `getOrganizationBudget` if
  jobs are stuck `QUEUED` with no error and no expired lease at all; the
  org may simply be over budget for the month.
