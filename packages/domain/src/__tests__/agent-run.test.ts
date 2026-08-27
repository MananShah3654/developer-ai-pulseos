import { describe, expect, it } from 'vitest';

import { AppError } from '@pulseos/shared';

import {
  AGENT_STEPS,
  completeAgentRun,
  failAgentRun,
  recordAgentAction,
  recordAgentStep,
  startAgentRun,
} from '../agent-run';

const NOW = new Date('2026-01-01T00:00:00.000Z');

function newRun() {
  return startAgentRun({
    id: 'run_1',
    organizationId: 'org_a',
    userId: 'user_a',
    agentName: 'orchestrator',
    modelProvider: 'mock',
    promptVersion: 'orchestrator.v1',
    inputSummary: 'What is blocked?',
    now: NOW,
  });
}

describe('startAgentRun', () => {
  it('starts RUNNING with no steps or actions', () => {
    const run = newRun();

    expect(run.status).toBe('RUNNING');
    expect(run.steps).toEqual([]);
    expect(run.actions).toEqual([]);
    expect(run.result).toBeNull();
  });
});

describe('recordAgentStep', () => {
  it('accepts steps in the exact §18 contract order', () => {
    let run = newRun();

    for (const step of AGENT_STEPS) {
      run = recordAgentStep(run, step, `did ${step}`, NOW);
    }

    expect(run.steps.map((s) => s.step)).toEqual(AGENT_STEPS);
  });

  it('refuses a step out of order', () => {
    const run = newRun();

    expect(() => recordAgentStep(run, 'PLAN', 'skipped OBSERVE/UNDERSTAND', NOW)).toThrowError(
      AppError,
    );
  });

  it('refuses a repeated step', () => {
    let run = newRun();
    run = recordAgentStep(run, 'OBSERVE', 'first', NOW);

    expect(() => recordAgentStep(run, 'OBSERVE', 'again', NOW)).toThrowError(AppError);
  });

  it('refuses to record a step once the run has completed', () => {
    let run = newRun();
    run = recordAgentStep(run, 'OBSERVE', 'first', NOW);
    run = completeAgentRun(run, { result: 'done', now: NOW });

    expect(() => recordAgentStep(run, 'UNDERSTAND', 'too late', NOW)).toThrowError(AppError);
  });
});

describe('recordAgentAction', () => {
  it('appends an action while the run is active', () => {
    const run = recordAgentAction(newRun(), {
      toolName: 'work.list',
      actionType: 'work.list',
      input: {},
      output: [],
      result: 'SUCCESS',
      approvalId: null,
      durationMs: 5,
      at: NOW,
    });

    expect(run.actions).toHaveLength(1);
    expect(run.actions[0]?.toolName).toBe('work.list');
  });
});

describe('completeAgentRun / failAgentRun', () => {
  it('completes with a result and usage figures', () => {
    const run = completeAgentRun(newRun(), {
      result: 'Nothing is blocked.',
      now: NOW,
      inputTokens: 10,
      outputTokens: 5,
    });

    expect(run.status).toBe('COMPLETED');
    expect(run.result).toBe('Nothing is blocked.');
    expect(run.inputTokens).toBe(10);
  });

  it('refuses to complete a run twice', () => {
    const run = completeAgentRun(newRun(), { result: 'done', now: NOW });

    expect(() => completeAgentRun(run, { result: 'again', now: NOW })).toThrowError(AppError);
  });

  it('fails a running run with an error message', () => {
    const run = failAgentRun(newRun(), 'provider unreachable', NOW);

    expect(run.status).toBe('FAILED');
    expect(run.errorMessage).toBe('provider unreachable');
  });

  it('failing an already-completed run is a no-op', () => {
    const completed = completeAgentRun(newRun(), { result: 'done', now: NOW });
    const failed = failAgentRun(completed, 'too late', NOW);

    expect(failed).toEqual(completed);
  });
});
