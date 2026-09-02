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
# Milestone 16 — Coding Agent Execution and Pull Request Delivery

Read `/docs/AGENT_PROTOCOL.md` first.

Then read the architecture areas covering:

- GitHub integration
- AI employees, skills, assignments, and durable runs
- External writes, approvals, and verification
- Repository security and audit

## Goal

An approved Developer Agent assignment can execute in an isolated workspace, change code, run validation, and propose a pull request with complete evidence. PulseOS supervises an existing coding runtime rather than building a coding model.

## Scope — build this

- Add a `CodingRuntimeProvider` abstraction and one real adapter for the selected coding runtime.
- Create an isolated, task-scoped workspace with repository checkout and a unique branch.
- Mint short-lived, least-privilege repository credentials for the specific assignment.
- Provide only approved requirement, acceptance criteria, linked evidence, repository context, and allowed commands/tools.
- Support implementation plan, file changes, build/lint/test execution, diff summary, security scan, and PR proposal.
- Persist session metadata, commands, tool calls, changed files, logs, test results, costs, artifacts, and final diff/commit identifiers.
- Require approval before repository write operations unless the organization policy explicitly allows a lower-risk action.
- Require human review for pull requests; merging and deployment remain prohibited in this milestone.
- Handle review feedback as a new versioned assignment/run rather than silently rewriting history.
- Tear down the workspace and revoke credentials after completion, cancellation, or timeout.

## Explicitly out of scope

- Building a proprietary foundation model.
- Autonomous merge to protected branches.
- Autonomous production deployment.
- Persistent unrestricted shell access.
- Organization-wide repository credentials.

## Exit condition / acceptance criteria

For a seeded approved WorkItem, a Developer Agent creates an isolated branch, makes a small valid change, runs required checks, and proposes a linked GitHub PR. PulseOS displays the requirement-to-diff-to-test evidence chain, and the runtime cannot access an unauthorized repository or merge the PR.

## Relevant files (expected to be touched)

- `/packages/domain`
- `/packages/ai`
- `/packages/integrations/github`
- New coding-runtime integration package
- `/packages/storage`
- `/workers`
- `/apps/web`
- `/docs/architecture.md`

## Security considerations

- Isolate filesystem, process, credentials, network, CPU, memory, and execution time.
- Block secret exfiltration and redact secrets from prompts, logs, diffs, and artifacts.
- Apply command and network allowlists; treat repository content as untrusted input.
- Scan generated diffs and dependencies before PR proposal.
- Prevent branch protection, permission, CI, and security policy modification unless separately authorized.

## Tests required

- Contract tests for the coding-runtime provider.
- Unit tests for repository allowlisting, credential scope, command policy, and teardown.
- Integration test: assignment → workspace → branch → change → tests → approval → PR proposal.
- Negative tests for unauthorized repository access, prohibited commands, secret leakage, timeout, and duplicate PR creation.

---

