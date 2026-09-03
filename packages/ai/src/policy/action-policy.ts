/**
 * The Action Policy Engine (§22), separate from the model — the model never
 * decides its own permissions, this table does.
 *
 * Wired in Milestone 5 with nothing forbidden or approval-gated actually
 * reachable yet (only the read-only tool set exists); Milestone 6 plugs the
 * first real writes into the same three buckets rather than bolting a policy
 * layer on afterward.
 *
 * `ActionMode` (SUGGEST/ASSISTED/AUTONOMOUS, §22) is declared so the type
 * exists where future work expects it, but `classifyAction` does not yet
 * vary by mode — §22 does not specify how the three buckets below should
 * shift per mode, and the architecture's own culture (see `risk.ts`) is to
 * not invent behavior a spec doesn't actually describe. The buckets below
 * are the mode-independent "Initial policy" from §22, i.e. what ASSISTED
 * means; per-organization mode configuration is a named follow-up (see
 * `docs/CURRENT_TASK.md`), not something this milestone claims to do.
 */

export const ACTION_MODES = ['SUGGEST', 'ASSISTED', 'AUTONOMOUS'] as const;
export type ActionMode = (typeof ACTION_MODES)[number];

export const POLICY_DECISIONS = ['AUTO_ALLOWED', 'REQUIRES_APPROVAL', 'FORBIDDEN'] as const;
export type PolicyDecision = (typeof POLICY_DECISIONS)[number];

/**
 * Every action type any tool in this package can reach, plus the illustrative
 * §22 "Forbidden automatically" entries — included so the classifier and its
 * tests are meaningful even though no tool exposes them (§21: the model never
 * receives a capability it shouldn't have in the first place).
 */
export const ACTION_TYPES = [
  // Auto-allowed — read internal work, read Jira, summarize, propose (§22).
  'project.list',
  'project.get',
  'work.list',
  'work.get',
  'work.search',
  'work.createProposal',
  'team.getWorkload',
  'risk.list',
  'jira.searchIssues',
  'jira.getIssue',

  // Approval required — create/update Jira, assign, external communication (§22).
  'jira.createIssue',
  'jira.updateIssue',
  'jira.assignIssue',
  'jira.addComment',
  'jira.transitionIssue',

  // Approval required — creating a real internal WorkItem from an
  // AI-driven, unreviewed document or meeting extraction (Milestones 8-9).
  // Not literally named in §22's "Approval required" list — the list only
  // names Jira writes — but both milestones' own exit criteria require this
  // to "go through the same approval/audit path as Milestone 6", so each is
  // one more entry in the same fixed table rather than a special case.
  'work.createFromDocument',
  'work.createFromMeeting',

  // Approval required — creating a real internal Bug WorkItem from a QA
  // tester's reported test failure (Milestone 11). Same reasoning as the
  // two entries above: not literally named in §22's fixed list, but §35's
  // own exit criteria requires the same approval/duplicate-check path.
  'work.createFromQaReport',

  // Auto-allowed — AI-suggested test scenarios are suggestions only; QA
  // remains the decision-maker on pass/fail, and nothing is written (§35).
  // Same bucket as `work.createProposal` for the same reason.
  'qa.suggestTestScenarios',

  // Approval required — completing a durable agent-job's assigned task
  // (§76, Milestone 15) once its skill requires human sign-off. Generated
  // internally by the agent-job runtime, not proposed through a tool, but
  // classified here for the same reason as the two `work.createFrom*`
  // entries above: it goes through the identical Approval/audit path.
  'agentJob.completeTask',

  // Approval required — a Developer Agent opening a real pull request
  // (§77, Milestone 16). The milestone is explicit that "human review" is
  // required for PRs even though merging/deployment stay separately
  // prohibited (`production.mergePullRequest`/`production.deploy` below) —
  // this is the "propose" half of that boundary.
  'code.proposePullRequest',

  // Forbidden automatically (§22) — no tool in this package calls these; they
  // exist here only so "forbidden" is an enforced, testable classification
  // rather than an assumption.
  'jira.deleteIssue',
  'project.delete',
  'user.remove',
  'permission.change',
  'production.mergePullRequest',
  'production.deploy',
  'secret.expose',
] as const;
export type ActionType = (typeof ACTION_TYPES)[number];

const CLASSIFICATION: Record<ActionType, PolicyDecision> = {
  'project.list': 'AUTO_ALLOWED',
  'project.get': 'AUTO_ALLOWED',
  'work.list': 'AUTO_ALLOWED',
  'work.get': 'AUTO_ALLOWED',
  'work.search': 'AUTO_ALLOWED',
  'work.createProposal': 'AUTO_ALLOWED',
  'team.getWorkload': 'AUTO_ALLOWED',
  'risk.list': 'AUTO_ALLOWED',
  'jira.searchIssues': 'AUTO_ALLOWED',
  'jira.getIssue': 'AUTO_ALLOWED',

  'jira.createIssue': 'REQUIRES_APPROVAL',
  'jira.updateIssue': 'REQUIRES_APPROVAL',
  'jira.assignIssue': 'REQUIRES_APPROVAL',
  'jira.addComment': 'REQUIRES_APPROVAL',
  'jira.transitionIssue': 'REQUIRES_APPROVAL',
  'work.createFromDocument': 'REQUIRES_APPROVAL',
  'work.createFromMeeting': 'REQUIRES_APPROVAL',
  'work.createFromQaReport': 'REQUIRES_APPROVAL',
  'qa.suggestTestScenarios': 'AUTO_ALLOWED',
  'agentJob.completeTask': 'REQUIRES_APPROVAL',
  'code.proposePullRequest': 'REQUIRES_APPROVAL',

  'jira.deleteIssue': 'FORBIDDEN',
  'project.delete': 'FORBIDDEN',
  'user.remove': 'FORBIDDEN',
  'permission.change': 'FORBIDDEN',
  'production.mergePullRequest': 'FORBIDDEN',
  'production.deploy': 'FORBIDDEN',
  'secret.expose': 'FORBIDDEN',
};

export function classifyAction(actionType: ActionType): PolicyDecision {
  return CLASSIFICATION[actionType];
}

export function isActionType(value: string): value is ActionType {
  return Object.hasOwn(CLASSIFICATION, value);
}
