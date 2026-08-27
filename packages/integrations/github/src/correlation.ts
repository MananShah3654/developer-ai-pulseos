/**
 * Jira ↔ GitHub correlation (§29) — the deterministic half. Tried first,
 * always: a branch name, commit message, or PR title/body that names a Jira
 * key is not ambiguous about *which string* it named, only about whether an
 * internal `WorkItem` links to that key yet (a separate, later lookup).
 *
 * Examples this matches, straight from §29:
 *   feature/JHAX-482-refund
 *   JHAX-482 Handle partial refund validation
 *   JHAX-482 - Refund processing
 */
const JIRA_KEY_PATTERN = /\b[A-Z][A-Z0-9]{1,9}-\d+\b/g;

export function extractJiraKeys(
  ...texts: readonly (string | null | undefined)[]
): readonly string[] {
  const found = new Set<string>();

  for (const text of texts) {
    if (text === null || text === undefined) continue;

    for (const match of text.matchAll(JIRA_KEY_PATTERN)) {
      found.add(match[0]);
    }
  }

  return [...found];
}
