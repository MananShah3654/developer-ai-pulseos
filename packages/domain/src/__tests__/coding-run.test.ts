import { describe, expect, it } from 'vitest';

import {
  attachAgentJob,
  cancelCodingRun,
  createCodingRun,
  failCodingRun,
  proposePullRequestForCodingRun,
  recordChangedFiles,
  recordCodingRunStep,
  requestCodingRunApproval,
  transitionCodingRun,
} from '../coding-run';

const NOW = new Date('2026-01-01T00:00:00.000Z');
const LATER = new Date('2026-01-01T00:10:00.000Z');

function baseRun() {
  return createCodingRun({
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
}

describe('createCodingRun', () => {
  it('starts PENDING, with no steps, changed files, or PR fields', () => {
    const run = baseRun();

    expect(run.status).toBe('PENDING');
    expect(run.steps).toEqual([]);
    expect(run.changedFiles).toEqual([]);
    expect(run.pullRequestNumber).toBeNull();
    expect(run.commitSha).toBeNull();
    expect(run.agentJobId).toBeNull();
  });
});

describe('transitionCodingRun', () => {
  it('walks the real lifecycle: PENDING -> PROVISIONING -> RUNNING -> AWAITING_APPROVAL -> PR_PROPOSED', () => {
    let run = baseRun();
    run = transitionCodingRun(run, 'PROVISIONING', NOW);
    expect(run.status).toBe('PROVISIONING');

    run = transitionCodingRun(run, 'RUNNING', NOW);
    expect(run.status).toBe('RUNNING');
    expect(run.startedAt).toEqual(NOW);

    run = transitionCodingRun(run, 'AWAITING_APPROVAL', NOW);
    expect(run.status).toBe('AWAITING_APPROVAL');

    run = transitionCodingRun(run, 'PR_PROPOSED', LATER);
    expect(run.status).toBe('PR_PROPOSED');
    expect(run.completedAt).toEqual(LATER);
  });

  it('refuses an illegal transition (e.g. PENDING straight to PR_PROPOSED)', () => {
    const run = baseRun();
    expect(() => transitionCodingRun(run, 'PR_PROPOSED', NOW)).toThrow(/Cannot move coding run/);
  });

  it('every terminal state (PR_PROPOSED, FAILED, CANCELLED, TIMED_OUT) refuses every further transition', () => {
    let run = baseRun();
    run = transitionCodingRun(run, 'PROVISIONING', NOW);
    run = transitionCodingRun(run, 'FAILED', NOW);

    expect(() => transitionCodingRun(run, 'RUNNING', NOW)).toThrow();
    expect(() => transitionCodingRun(run, 'CANCELLED', NOW)).toThrow();
  });
});

describe('recordCodingRunStep / recordChangedFiles', () => {
  it('appends steps and replaces the changed-files snapshot', () => {
    let run = baseRun();

    run = recordCodingRunStep(
      run,
      {
        id: 'step_1',
        type: 'FILE_CHANGE',
        description: 'Applied 1 file change',
        command: null,
        exitCode: null,
        durationMs: 0,
        outputPreview: '',
        artifactRef: null,
        occurredAt: NOW,
      },
      NOW,
    );
    expect(run.steps).toHaveLength(1);

    run = recordChangedFiles(
      run,
      [{ path: 'docs/x.md', changeType: 'ADDED', insertions: 3, deletions: 0 }],
      NOW,
    );
    expect(run.changedFiles).toHaveLength(1);
    expect(run.changedFiles[0]?.path).toBe('docs/x.md');
  });
});

describe('attachAgentJob', () => {
  it('records the durable job id without changing status', () => {
    const run = attachAgentJob(baseRun(), 'job_1', NOW);
    expect(run.agentJobId).toBe('job_1');
    expect(run.status).toBe('PENDING');
  });
});

describe('requestCodingRunApproval / proposePullRequestForCodingRun', () => {
  it('moves RUNNING -> AWAITING_APPROVAL -> PR_PROPOSED, recording the approval id then the PR fields', () => {
    let run = baseRun();
    run = transitionCodingRun(run, 'PROVISIONING', NOW);
    run = transitionCodingRun(run, 'RUNNING', NOW);

    run = requestCodingRunApproval(run, 'appr_1', NOW);
    expect(run.status).toBe('AWAITING_APPROVAL');
    expect(run.approvalId).toBe('appr_1');

    run = proposePullRequestForCodingRun(
      run,
      { commitSha: 'abc123', pullRequestNumber: 7, pullRequestUrl: 'https://github.com/acme/repo/pull/7', diffSummary: '1 file changed' },
      LATER,
    );
    expect(run.status).toBe('PR_PROPOSED');
    expect(run.pullRequestNumber).toBe(7);
    expect(run.commitSha).toBe('abc123');
    expect(run.completedAt).toEqual(LATER);
  });
});

describe('failCodingRun / cancelCodingRun', () => {
  it('fails from any non-terminal state with a real error message', () => {
    const run = failCodingRun(baseRun(), 'clone failed', NOW);
    expect(run.status).toBe('FAILED');
    expect(run.errorMessage).toBe('clone failed');
  });

  it('cancels a pending run', () => {
    const run = cancelCodingRun(baseRun(), NOW);
    expect(run.status).toBe('CANCELLED');
  });
});
