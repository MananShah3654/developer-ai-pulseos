# Milestone 11 — QA

Read `/docs/AGENT_PROTOCOL.md` first (process/rules — applies always).
Then read only these sections of `/docs/architecture.md` before starting:

- §35 QA UX
- §12 Requirements & Evidence (acceptance criteria, implementation context)
- §27 Duplicate Detection (reused for bug creation)

## Goal

QA has a focused workspace and can turn a failed test into a fully evidenced bug proposal without leaving the flow.

## Scope — build this

- QA navigation and views per §35: Ready to Test, Testing, Failed, Retest, Release Ready.
- Task view surfacing requirement, acceptance criteria, source evidence, and implementation/PR context (from Milestones 8/9/7) so QA doesn't need to hunt for context.
- AI-suggested test scenarios derived from requirement + acceptance criteria + implementation context — suggestions only; QA remains the decision-maker on pass/fail.
- Bug creation flow: tester describes a failure (+ optional screenshot), AI proposes a structured bug (title, description, steps to reproduce, expected/actual behavior, severity, linked requirement, evidence) through the same approval/duplicate-check path as prior write flows.

## Explicitly out of scope for this milestone

- Video evidence for bugs — screenshot support is the MVP bar per the architecture; video can follow later.

## Exit condition / acceptance criteria

A QA user on a seeded 'testing' item can report a failure in plain language, get a correctly structured bug proposal with evidence, and approve it into a real linked WorkItem/Jira bug.

## Relevant files (expected to be touched)

- /apps/web (QA workspace)
- /packages/ai (test-suggestion + bug-extraction schemas)

## Security considerations

Screenshot uploads go through the same MIME/size validation as Milestone 8's document uploads.

## Tests required

Unit test for bug-proposal schema validation. Integration test for the report-failure → proposal → approval → linked-bug chain.
