import type { JiraCreateIssueInput, JiraIssue, JiraService } from '@pulseos/integrations-jira';

import { defineTool, type ToolDefinition } from './types';

/**
 * Jira tools (§21, Milestone 6). Read tools execute immediately, the same as
 * the Milestone 5 work tools; the write tools below are also plain typed
 * functions — what makes them safe is that the orchestrator never calls
 * `.run()` on one until `classifyAction('jira.createIssue')` etc. has been
 * checked and, where required, an `Approval` has actually been approved
 * (`write-orchestrator.ts`). The tool itself has no policy logic — the
 * policy engine is what decides whether it may run, on purpose (§22).
 */
export function createJiraTools(jira: JiraService) {
  const searchIssues: ToolDefinition<{ projectKey: string; text?: string }, readonly JiraIssue[]> =
    defineTool({
      name: 'jira.searchIssues',
      actionType: 'jira.searchIssues',
      description: 'Search issues in a mapped Jira project.',
      run: async (input) => jira.searchIssues(input),
    });

  const getIssue: ToolDefinition<{ key: string }, JiraIssue> = defineTool({
    name: 'jira.getIssue',
    actionType: 'jira.getIssue',
    description: 'Get one Jira issue by key.',
    run: async ({ key }) => jira.getIssue(key),
  });

  const createIssue: ToolDefinition<JiraCreateIssueInput, JiraIssue> = defineTool({
    name: 'jira.createIssue',
    actionType: 'jira.createIssue',
    description: 'Create a Jira issue. Requires approval.',
    run: async (input) => jira.createIssue(input),
  });

  const updateIssue: ToolDefinition<
    { key: string; summary?: string; description?: string | null },
    JiraIssue
  > = defineTool({
    name: 'jira.updateIssue',
    actionType: 'jira.updateIssue',
    description: 'Update a Jira issue. Requires approval.',
    run: async ({ key, ...input }) => jira.updateIssue(key, input),
  });

  const assignIssue: ToolDefinition<{ key: string; accountId: string | null }, void> = defineTool({
    name: 'jira.assignIssue',
    actionType: 'jira.assignIssue',
    description: 'Assign or unassign a Jira issue. Requires approval.',
    run: async ({ key, accountId }) => jira.assignIssue(key, accountId),
  });

  const addComment: ToolDefinition<{ key: string; body: string }, void> = defineTool({
    name: 'jira.addComment',
    actionType: 'jira.addComment',
    description: 'Add a comment to a Jira issue. Requires approval (external communication).',
    run: async ({ key, body }) => jira.addComment(key, body),
  });

  const transitionIssue: ToolDefinition<{ key: string; transitionId: string }, void> = defineTool({
    name: 'jira.transitionIssue',
    actionType: 'jira.transitionIssue',
    description: 'Move a Jira issue through a workflow transition. Requires approval.',
    run: async ({ key, transitionId }) => jira.transitionIssue(key, transitionId),
  });

  return {
    searchIssues,
    getIssue,
    createIssue,
    updateIssue,
    assignIssue,
    addComment,
    transitionIssue,
  };
}
