# Claude Code Instructions

## Token & Context Efficiency

Token efficiency is a priority.

1. NEVER scan the entire repository unless explicitly requested.
2. Read only files directly relevant to the current task.
3. Before implementation, identify the likely files required.
4. Prefer a maximum of 3-5 files per task where practical.
5. Do not repeatedly read files already inspected in the current session.
6. Do not read large documentation files unless required.
7. Use targeted search instead of opening entire directories/files.
8. Do not explain obvious code unless asked.
9. Keep responses concise.
10. Do not generate summaries after every change.
11. Do not generate documentation unless requested.
12. Do not run the entire test suite for small changes.
13. Run only tests related to changed modules.
14. Do not refactor unrelated working code.
15. Reuse existing components, utilities, types and services.
16. Do not install new dependencies when an existing solution works.
17. Make the smallest change that correctly completes the task.

## Before Coding

For every task:

1. Understand the request.
2. Search only for relevant files.
3. Identify dependencies.
4. Make the minimum necessary changes.
5. Test only the affected functionality.

Do not perform broad repository exploration unless necessary.

## Context

Read `docs/CURRENT_TASK.md` first when it exists.

Use it to understand:
- Current module
- What is already completed
- What needs to be implemented
- Files/modules that should not be modified

## Architecture

Consult `docs/ARCHITECTURE.md` only when architectural context is required.

Do NOT repeatedly read it for simple UI changes, bug fixes, CRUD operations,
tests, styling changes, or other localized tasks.

## Response Style

Keep Claude Code responses short.

Preferred:

Changed:
- `file1.ts`
- `file2.ts`

Result:
- Added collaborator detail API
- Added validation
- Tests passed

Avoid long explanations unless explicitly requested.