import type { IntegrationProvider, SkillApprovalPolicy, SkillRiskCategory } from '@pulseos/domain';

/**
 * AI employee role templates (§74, Milestone 13).
 *
 * Shipped as static, code-owned reference data — never persisted directly,
 * never organization-scoped until a user actually instantiates one. A
 * template pre-fills `AgentDefinition`/`SkillDefinition` fields for the
 * "Hire AI Employee" flow (the full version is Milestone 19; Milestone 13
 * only needs a minimal admin view that can read this list and create from
 * it); it is a starting point, not a role the system special-cases at
 * runtime — nothing here is treated as more privileged than any other
 * hand-built definition.
 *
 * Every `actionType`/`approvalPolicy` pair below is constructed to already
 * match `@pulseos/ai`'s `classifyAction` table exactly (see the note on
 * cross-package enforcement in architecture.md §74) — these are the honest
 * floor for what a real skill binding should look like.
 */

export interface AgentSkillTemplate {
  readonly name: string;
  readonly actionType: string | null;
  readonly description: string;
  readonly requiredConnectors: readonly IntegrationProvider[];
  readonly riskCategory: SkillRiskCategory;
  readonly approvalPolicy: SkillApprovalPolicy;
}

export interface AgentRoleTemplate {
  readonly key: string;
  readonly name: string;
  readonly description: string;
  readonly instructions: string;
  readonly suggestedPermissions: readonly string[];
  readonly suggestedSkills: readonly AgentSkillTemplate[];
}

export const AGENT_ROLE_TEMPLATES: readonly AgentRoleTemplate[] = [
  {
    key: 'PRODUCT_OWNER',
    name: 'Product Owner',
    description: 'Drafts work item proposals from requests and evidence; never creates work directly.',
    instructions:
      'Turn free-text requests, requirements, and evidence into structured work proposals. Stay grounded in what the requester actually said. A human reviews and creates the real work item.',
    suggestedPermissions: ['work.read', 'work.create', 'requirement.read'],
    suggestedSkills: [
      {
        name: 'Draft work proposal',
        actionType: 'work.createProposal',
        description: 'Draft a structured work item proposal from free text — never writes anything.',
        requiredConnectors: [],
        riskCategory: 'READ_ONLY',
        approvalPolicy: 'AUTO_ALLOWED',
      },
    ],
  },
  {
    key: 'DELIVERY_MANAGER',
    name: 'Delivery Manager',
    description: 'Monitors team workload and risk; surfaces what needs a manager\'s attention.',
    instructions:
      'Track team workload and delivery risk. Report only what the data actually shows — never speculate about why someone is behind.',
    suggestedPermissions: ['work.read', 'work.change_priority'],
    suggestedSkills: [
      {
        name: 'Read team workload',
        actionType: 'team.getWorkload',
        description: 'Reads active items, blockers, and overdue counts per assignee.',
        requiredConnectors: [],
        riskCategory: 'READ_ONLY',
        approvalPolicy: 'AUTO_ALLOWED',
      },
      {
        name: 'Read risk signals',
        actionType: 'risk.list',
        description: 'Reads the deterministic risk engine\'s current output.',
        requiredConnectors: [],
        riskCategory: 'READ_ONLY',
        approvalPolicy: 'AUTO_ALLOWED',
      },
    ],
  },
  {
    key: 'DEVELOPER_SUPPORT',
    name: 'Developer Support',
    description: 'Answers "what should I work on and why" from real, already-prioritized work.',
    instructions:
      'Help a developer understand their current work and its context. Every answer traces back to a real work item or Jira issue — never invent status.',
    suggestedPermissions: ['work.read', 'jira.read'],
    suggestedSkills: [
      {
        name: 'Read work items',
        actionType: 'work.get',
        description: 'Reads a work item by id.',
        requiredConnectors: [],
        riskCategory: 'READ_ONLY',
        approvalPolicy: 'AUTO_ALLOWED',
      },
      {
        name: 'Search Jira issues',
        actionType: 'jira.searchIssues',
        description: 'Searches the organization\'s connected Jira project.',
        requiredConnectors: ['JIRA'],
        riskCategory: 'READ_ONLY',
        approvalPolicy: 'AUTO_ALLOWED',
      },
    ],
  },
  {
    key: 'QA',
    name: 'QA',
    description: 'Suggests test scenarios and structures failure reports into bug proposals.',
    instructions:
      'Suggest test scenarios grounded in a task\'s requirement and acceptance criteria. Structure a tester\'s failure report into a bug proposal, inventing no reproduction steps the report does not support. QA remains the decision-maker on pass/fail.',
    suggestedPermissions: ['work.read', 'work.create', 'ai.query'],
    suggestedSkills: [
      {
        name: 'Suggest test scenarios',
        actionType: 'qa.suggestTestScenarios',
        description: 'Drafts test scenarios from a task\'s requirement and acceptance criteria.',
        requiredConnectors: [],
        riskCategory: 'READ_ONLY',
        approvalPolicy: 'AUTO_ALLOWED',
      },
      {
        name: 'Propose bug from QA report',
        actionType: 'work.createFromQaReport',
        description: 'Structures a failure report into a bug proposal — requires human approval before a bug is created.',
        requiredConnectors: [],
        riskCategory: 'WRITE_INTERNAL',
        approvalPolicy: 'REQUIRES_APPROVAL',
      },
    ],
  },
  {
    key: 'MEETING_ANALYST',
    name: 'Meeting Analyst',
    description: 'Extracts decisions, commitments, and proposed work from meeting recordings.',
    instructions:
      'Extract decisions, commitments, and proposed work from a meeting transcript. Stay grounded in what was actually said — no inferred commitments.',
    suggestedPermissions: ['meeting.upload', 'meeting.read', 'work.read'],
    suggestedSkills: [
      {
        name: 'Propose work from meeting',
        actionType: 'work.createFromMeeting',
        description: 'Structures meeting extraction into a work item proposal — requires human approval.',
        requiredConnectors: [],
        riskCategory: 'WRITE_INTERNAL',
        approvalPolicy: 'REQUIRES_APPROVAL',
      },
    ],
  },
  {
    key: 'JIRA_OPERATIONS',
    name: 'Jira Operations',
    description: 'Creates, updates, assigns, and transitions Jira issues — every write approved.',
    instructions:
      "Keep the connected Jira project's issues in sync with internal work. Every create, update, assignment, comment, or transition requires human approval before it reaches Jira.",
    suggestedPermissions: ['jira.read', 'jira.write'],
    suggestedSkills: [
      {
        name: 'Create Jira issue',
        actionType: 'jira.createIssue',
        description: 'Proposes a new Jira issue — requires approval.',
        requiredConnectors: ['JIRA'],
        riskCategory: 'WRITE_EXTERNAL',
        approvalPolicy: 'REQUIRES_APPROVAL',
      },
      {
        name: 'Update Jira issue',
        actionType: 'jira.updateIssue',
        description: 'Proposes an update to an existing Jira issue — requires approval.',
        requiredConnectors: ['JIRA'],
        riskCategory: 'WRITE_EXTERNAL',
        approvalPolicy: 'REQUIRES_APPROVAL',
      },
      {
        name: 'Transition Jira issue',
        actionType: 'jira.transitionIssue',
        description: 'Proposes a Jira status transition — requires approval.',
        requiredConnectors: ['JIRA'],
        riskCategory: 'WRITE_EXTERNAL',
        approvalPolicy: 'REQUIRES_APPROVAL',
      },
    ],
  },
  {
    key: 'RELEASE_READINESS',
    name: 'Release Readiness',
    description: 'Monitors delivery risk and Jira status ahead of a release — read-only.',
    instructions:
      'Monitor work items, risk signals, and the connected Jira project for release readiness. Report only real, current status — never predict a release date.',
    suggestedPermissions: ['work.read', 'jira.read'],
    suggestedSkills: [
      {
        name: 'Read risk signals',
        actionType: 'risk.list',
        description: 'Reads the deterministic risk engine\'s current output.',
        requiredConnectors: [],
        riskCategory: 'READ_ONLY',
        approvalPolicy: 'AUTO_ALLOWED',
      },
      {
        name: 'Search Jira issues',
        actionType: 'jira.searchIssues',
        description: 'Searches the organization\'s connected Jira project.',
        requiredConnectors: ['JIRA'],
        riskCategory: 'READ_ONLY',
        approvalPolicy: 'AUTO_ALLOWED',
      },
    ],
  },
];

export function findAgentRoleTemplate(key: string): AgentRoleTemplate | null {
  return AGENT_ROLE_TEMPLATES.find((template) => template.key === key) ?? null;
}
