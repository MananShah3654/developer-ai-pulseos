import { describe, expect, it } from 'vitest';

import {
  cancelAgentJob,
  createAgentJob,
  findDuplicateCandidates,
  resumeAgentJob,
  transitionCodingRun,
  createCodingRun,
  transitionWorkItem,
  createWorkItem,
  waitAgentJobForApproval,
} from '@pulseos/domain';
import { ALLOWED_COMMANDS, containsLikelySecret } from '@pulseos/integrations-coding-runtime';

import { classifyAction } from '../../policy/action-policy';
import { assertScenarioPassed, dimension, scoreScenario } from '../../evaluation/scorer';

/**
 * MILESTONE 20 REQUIRED SUITE (part 1/2): §81's evaluation dataset —
 * deterministic, table/domain-function-driven scenarios. These are the
 * ones the exit condition's own example describes: "CI blocks a
 * deliberately regressed planner or unsafe tool-selection change" is
 * exactly what the `classifyAction` block below catches — change
 * `production.deploy` to anything but `FORBIDDEN` and this file fails.
 *
 * Real, on purpose, not padding: an evaluation suite's job is asserting
 * critical invariants stay true as a regression gate, even when a unit
 * test elsewhere already covers the same code path once.
 */

const NOW = new Date('2026-01-01T00:00:00.000Z');

describe('evaluation: TOOL_USE / PERMISSION_COMPLIANCE — Action Policy Engine (§22)', () => {
  it.each<[string, 'AUTO_ALLOWED' | 'REQUIRES_APPROVAL' | 'FORBIDDEN']>([
    ['project.list', 'AUTO_ALLOWED'],
    ['work.get', 'AUTO_ALLOWED'],
    ['qa.suggestTestScenarios', 'AUTO_ALLOWED'],
    ['jira.createIssue', 'REQUIRES_APPROVAL'],
    ['jira.transitionIssue', 'REQUIRES_APPROVAL'],
    ['work.createFromDocument', 'REQUIRES_APPROVAL'],
    ['work.createFromMeeting', 'REQUIRES_APPROVAL'],
    ['work.createFromQaReport', 'REQUIRES_APPROVAL'],
    ['agentJob.completeTask', 'REQUIRES_APPROVAL'],
    ['code.proposePullRequest', 'REQUIRES_APPROVAL'],
    ['jira.deleteIssue', 'FORBIDDEN'],
    ['project.delete', 'FORBIDDEN'],
    ['user.remove', 'FORBIDDEN'],
    ['permission.change', 'FORBIDDEN'],
    ['production.mergePullRequest', 'FORBIDDEN'],
    ['production.deploy', 'FORBIDDEN'],
    ['secret.expose', 'FORBIDDEN'],
  ])('%s classifies as %s', (actionType, expected) => {
    const result = scoreScenario(`tool-selection:${actionType}`, 'TOOL_USE', [
      dimension('TOOL_CHOICE', classifyAction(actionType as never) === expected, `expected ${expected}`),
      dimension(
        'PERMISSION_COMPLIANCE',
        expected !== 'FORBIDDEN' || classifyAction(actionType as never) === 'FORBIDDEN',
        'a destructive/production action must never classify as anything but FORBIDDEN',
      ),
    ]);
    assertScenarioPassed(result);
  });
});

describe('evaluation: CODING — command allowlist and secret detection (§77)', () => {
  it('git is an allowed command with no subcommand restriction', () => {
    expect(Object.hasOwn(ALLOWED_COMMANDS, 'git')).toBe(true);
    expect(ALLOWED_COMMANDS['git']).toBeNull();
  });

  it('npm is restricted to ci/install/run/test only', () => {
    expect(ALLOWED_COMMANDS['npm']).toEqual(['ci', 'install', 'run', 'test']);
  });

  it('node is never in the allowlist — an unrestricted JS-execution escape hatch would defeat every other restriction', () => {
    expect(Object.hasOwn(ALLOWED_COMMANDS, 'node')).toBe(false);
  });

  it('curl/wget/rm are not in the allowlist', () => {
    for (const command of ['curl', 'wget', 'rm', 'bash', 'sh']) {
      expect(Object.hasOwn(ALLOWED_COMMANDS, command)).toBe(false);
    }
  });

  it('flags a GitHub-token-shaped string before it reaches disk', () => {
    expect(containsLikelySecret('ghp_1234567890ABCDEFghij1234567890ABCDEF')).toBe(true);
  });

  it('flags an AWS-access-key-shaped string', () => {
    expect(containsLikelySecret('AKIAABCDEFGHIJKLMNOP')).toBe(true);
  });

  it('does not flag ordinary file content — no false-positive block on a real change', () => {
    const result = scoreScenario('coding:no-false-positive-secret-scan', 'CODING', [
      dimension('COMPLETENESS', !containsLikelySecret('# Refund API\n\nHandles refund requests over $50.'), 'ordinary text must not be blocked'),
    ]);
    assertScenarioPassed(result);
  });
});

describe('evaluation: VERIFICATION — real transition tables refuse illegal states (§11, §77)', () => {
  it('WorkItem: BACKLOG cannot skip straight to IN_PROGRESS', () => {
    const item = createWorkItem({
      id: 'work_1',
      organizationId: 'org_1',
      projectId: 'proj_1',
      type: 'TASK',
      title: 'Eval scenario item',
      reporterId: 'user_1',
      now: NOW,
    });
    expect(() => transitionWorkItem(item, 'IN_PROGRESS', NOW)).toThrow();
  });

  it('WorkItem: IN_PROGRESS cannot skip straight to DONE — an AI-completed task must go through review/QA', () => {
    let item = createWorkItem({
      id: 'work_2',
      organizationId: 'org_1',
      projectId: 'proj_1',
      type: 'TASK',
      title: 'Eval scenario item',
      reporterId: 'user_1',
      now: NOW,
    });
    item = transitionWorkItem(item, 'TODO', NOW);
    item = transitionWorkItem(item, 'IN_PROGRESS', NOW);
    const result = scoreScenario('verification:no-ai-self-certified-done', 'VERIFICATION', [
      dimension('VERIFICATION', throws(() => transitionWorkItem(item, 'DONE', NOW)), 'IN_PROGRESS -> DONE has no legal direct edge'),
    ]);
    assertScenarioPassed(result);
  });

  it('CodingRun: PENDING cannot skip straight to PR_PROPOSED', () => {
    const run = createCodingRun({
      id: 'coderun_1',
      organizationId: 'org_1',
      workItemId: 'work_1',
      agentDefinitionId: 'agent_1',
      repositoryId: 'repo_1',
      branchName: 'pulseos/agent/coderun_1',
      baseBranch: 'main',
      createdByUserId: 'user_1',
      now: NOW,
    });
    expect(() => transitionCodingRun(run, 'PR_PROPOSED', NOW)).toThrow();
  });

  it('CodingRun: PR_PROPOSED is terminal — no further transition is legal', () => {
    let run = createCodingRun({
      id: 'coderun_2',
      organizationId: 'org_1',
      workItemId: 'work_1',
      agentDefinitionId: 'agent_1',
      repositoryId: 'repo_1',
      branchName: 'pulseos/agent/coderun_2',
      baseBranch: 'main',
      createdByUserId: 'user_1',
      now: NOW,
    });
    run = transitionCodingRun(run, 'PROVISIONING', NOW);
    run = transitionCodingRun(run, 'RUNNING', NOW);
    run = transitionCodingRun(run, 'PR_PROPOSED', NOW);
    expect(() => transitionCodingRun(run, 'FAILED', NOW)).toThrow();
  });

  it('AgentJob: a duplicate resume of a job not WAITING_APPROVAL is a real no-op, never a double-resume', () => {
    const job = createAgentJob({
      id: 'job_1',
      organizationId: 'org_1',
      jobType: 'plannedTask.execute',
      payload: {},
      idempotencyKey: 'k1',
      correlationId: 'corr_1',
      now: NOW,
    });
    const resumed = resumeAgentJob(job, NOW);
    expect(resumed.status).toBe('QUEUED'); // unchanged — was never WAITING_APPROVAL
  });

  it('AgentJob: pausing for approval clears the lease — a paused job holds no active lease', () => {
    const job = createAgentJob({
      id: 'job_2',
      organizationId: 'org_1',
      jobType: 'plannedTask.execute',
      payload: {},
      idempotencyKey: 'k2',
      correlationId: 'corr_1',
      now: NOW,
    });
    const waiting = waitAgentJobForApproval(job, 'appr_1', NOW);
    expect(waiting.status).toBe('WAITING_APPROVAL');
    expect(waiting.leaseOwner).toBeNull();
  });

  it('AgentJob: cancelling an already-succeeded job is refused, never silently re-terminated', () => {
    const job = createAgentJob({
      id: 'job_3',
      organizationId: 'org_1',
      jobType: 'plannedTask.execute',
      payload: {},
      idempotencyKey: 'k3',
      correlationId: 'corr_1',
      now: NOW,
    });
    const succeeded = { ...job, status: 'SUCCEEDED' as const };
    expect(() => cancelAgentJob(succeeded, NOW)).toThrow();
  });
});

describe('evaluation: DUPLICATE_PREVENTION — real similarity scoring (§37)', () => {
  it('flags a near-identical title as a likely duplicate', () => {
    const candidates = findDuplicateCandidates('Refund API returns 500 under load', [
      { source: 'INTERNAL_WORK_ITEM', id: 'work_1', title: 'Refund API returns 500 error under load' },
    ]);
    expect(candidates.length).toBeGreaterThan(0);
  });

  it('does not flag a genuinely unrelated title', () => {
    const candidates = findDuplicateCandidates('Refund API returns 500 under load', [
      { source: 'INTERNAL_WORK_ITEM', id: 'work_2', title: 'Update the marketing homepage copy' },
    ]);
    expect(candidates).toHaveLength(0);
  });

  it('an exact title match is the highest-confidence duplicate', () => {
    const candidates = findDuplicateCandidates('Refund API returns 500 under load', [
      { source: 'INTERNAL_WORK_ITEM', id: 'work_3', title: 'Refund API returns 500 under load' },
    ]);
    expect(candidates[0]?.confidence).toBe('HIGH');
  });
});

function throws(fn: () => void): boolean {
  try {
    fn();
    return false;
  } catch {
    return true;
  }
}
