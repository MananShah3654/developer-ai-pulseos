# Runbook: Coding Runtime Incident

Scope: `LocalGitCodingRuntimeProvider`/`CodingRun` (§77) — a Developer
Agent's isolated workspace.

## Symptoms

- A `CodingRun` stuck `PROVISIONING`/`RUNNING` past its
  `WORKSPACE_TIMEOUT_MS` (2 minutes, §77).
- Unexpected file changes in a pushed branch that don't match what
  `CodeChangePlan.files` proposed.
- Secret-shaped content appearing in a pushed branch or PR (should have
  been blocked pre-write by the §77 security scan — if it wasn't, that
  scan itself needs review, see below).
- A workspace temp directory left behind after a crash (not cleaned up
  by `teardownWorkspace`).

## Diagnose

1. Read the `CodingRun.steps` (embedded, §77) — each real step
   (`PLAN`/`FILE_CHANGE`/`COMMAND`/`TEST_RUN`/`SECURITY_SCAN`) records
   its own `exitCode`/`outputPreview` (redacted, truncated). The last
   step reached is where it stopped.
2. If a step shows a `SECURITY_SCAN` block
   (`Refused to apply plan: secret-shaped content in <path>`), the plan
   never reached disk — this is the system working correctly, not an
   incident; verify the flagged content really was secret-shaped (a
   false positive is a real, separate bug in `containsLikelySecret`'s
   patterns, §77).
3. Check `CodingRun.commitSha`/`pullRequestUrl` against what's actually
   on the remote (GitHub, or the local bare-repo stand-in at
   `os.tmpdir()/pulseos-local-git-remotes/<repositoryId>` when running
   without real GitHub credentials) — a mismatch means the record and
   the real repository state have diverged.

## Immediate containment

1. **The workspace itself is disposable** — it's a scoped OS temp
   directory (`os.tmpdir()/pulseos-coding-*`), never the real repository.
   Deleting a leaked temp directory by hand is safe; nothing else
   depends on it once the run is no longer active.
2. **Revoke the minted credential** if the run used a real GitHub App
   installation token — `revokeInstallationToken` (§77) is normally
   called automatically at teardown; if teardown itself crashed before
   reaching it, revoke manually via the GitHub App's own installation
   settings (this system's own API does not expose a standalone revoke
   call outside a run's own teardown path).
3. **Cancel the `CodingRun`** — there is no dedicated cancel function on
   `CodingRun` today (unlike `AgentJob.cancelAgentJob`, §76); the
   practical stop is cancelling the underlying `AgentJob`
   (`cancelAgentJobForContext`, `goal.manage`) so `runWorkerOnce` never
   picks it up again.

## Recover

- A branch already pushed to the remote is real and durable regardless
  of workspace state (§77's own design: teardown happens right after
  push) — closing/deleting it, if it shouldn't exist, is a real action
  in the external Git host, not something this system can undo from its
  own side.
- Re-run the assignment (`POST /api/org/[slug]/work-items/[workItemId]/coding-assignments`)
  once the underlying cause is fixed — `startCodingAssignment` refuses a
  second active run on the same work item (§77) while one is still
  in-flight, so confirm the prior `CodingRun` reached a terminal status
  first.

## Prevent

- The command allowlist (`git`; `npm` restricted to
  `ci`/`install`/`run`/`test`; no `node` at all, §77) is the primary
  containment layer against a compromised or malicious proposed change —
  review it before ever widening it, and never add a raw shell/`node`
  entry without a real, reviewed reason.
- No container/VM sandbox exists in this environment (§77's own
  documented limitation) — process-level isolation (scoped temp dir,
  stripped environment, command allowlist, timeout) is what's real here.
  A production deployment should add container-level isolation before
  running against untrusted or lower-trust assignments.
