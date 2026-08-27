import { describe, expect, it } from 'vitest';

import { ACTION_TYPES, classifyAction, isActionType } from '../policy/action-policy';

describe('classifyAction', () => {
  it('auto-allows every read-only Milestone 5 tool', () => {
    const readOnly = [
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
    ] as const;

    for (const actionType of readOnly) {
      expect(classifyAction(actionType)).toBe('AUTO_ALLOWED');
    }
  });

  it('requires approval for every Jira write (§22)', () => {
    const writes = [
      'jira.createIssue',
      'jira.updateIssue',
      'jira.assignIssue',
      'jira.addComment',
      'jira.transitionIssue',
    ] as const;

    for (const actionType of writes) {
      expect(classifyAction(actionType)).toBe('REQUIRES_APPROVAL');
    }
  });

  it('requires approval before a document extraction becomes a real WorkItem (Milestone 8)', () => {
    expect(classifyAction('work.createFromDocument')).toBe('REQUIRES_APPROVAL');
  });

  it('requires approval before a meeting extraction becomes a real WorkItem (Milestone 9)', () => {
    expect(classifyAction('work.createFromMeeting')).toBe('REQUIRES_APPROVAL');
  });

  it('forbids the §22 "Forbidden automatically" actions outright', () => {
    const forbidden = [
      'jira.deleteIssue',
      'project.delete',
      'user.remove',
      'permission.change',
      'production.mergePullRequest',
      'production.deploy',
      'secret.expose',
    ] as const;

    for (const actionType of forbidden) {
      expect(classifyAction(actionType)).toBe('FORBIDDEN');
    }
  });

  it('classifies every declared ActionType exactly once, with no gaps', () => {
    for (const actionType of ACTION_TYPES) {
      expect(['AUTO_ALLOWED', 'REQUIRES_APPROVAL', 'FORBIDDEN']).toContain(
        classifyAction(actionType),
      );
    }
  });
});

describe('isActionType', () => {
  it('recognizes a declared action type', () => {
    expect(isActionType('jira.createIssue')).toBe(true);
  });

  it('rejects an unknown string rather than assuming it is safe', () => {
    expect(isActionType('jira.deleteEverything')).toBe(false);
  });
});
