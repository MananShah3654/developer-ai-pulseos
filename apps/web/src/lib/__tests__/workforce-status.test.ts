import { describe, expect, it } from 'vitest';

import {
  agentJobStatusLabel,
  codingRunStatusLabel,
  taskPlanStatusLabel,
  workforceStatusClassName,
  WORKFORCE_STATUS_LABELS,
} from '../workforce-status';

/**
 * MILESTONE 19 REQUIRED TEST: the explicit AI status vocabulary mapping
 * — every real `AgentJob`/`CodingRun`/`TaskPlan` state maps to one of
 * the nine declared labels, and every declared label has a real CSS
 * class (no unstyled state).
 */
describe('agentJobStatusLabel', () => {
  it('maps every real AgentJob status to a declared label', () => {
    expect(agentJobStatusLabel('QUEUED')).toBe('Queued');
    expect(agentJobStatusLabel('LEASED')).toBe('Running');
    expect(agentJobStatusLabel('RUNNING')).toBe('Running');
    expect(agentJobStatusLabel('WAITING_APPROVAL')).toBe('Waiting Approval');
    expect(agentJobStatusLabel('SUCCEEDED')).toBe('Completed');
    expect(agentJobStatusLabel('FAILED')).toBe('Failed');
    expect(agentJobStatusLabel('DEAD_LETTERED')).toBe('Failed');
    expect(agentJobStatusLabel('CANCELLED')).toBe('Cancelled');
  });
});

describe('codingRunStatusLabel', () => {
  it('maps every real CodingRun status to a declared label', () => {
    expect(codingRunStatusLabel('PENDING')).toBe('Queued');
    expect(codingRunStatusLabel('PROVISIONING')).toBe('Running');
    expect(codingRunStatusLabel('RUNNING')).toBe('Running');
    expect(codingRunStatusLabel('AWAITING_APPROVAL')).toBe('Waiting Approval');
    expect(codingRunStatusLabel('PR_PROPOSED')).toBe('Completed');
    expect(codingRunStatusLabel('FAILED')).toBe('Failed');
    expect(codingRunStatusLabel('TIMED_OUT')).toBe('Failed');
    expect(codingRunStatusLabel('CANCELLED')).toBe('Cancelled');
  });
});

describe('taskPlanStatusLabel', () => {
  it('maps every real TaskPlan status to a declared label', () => {
    expect(taskPlanStatusLabel('PROPOSED')).toBe('Proposed');
    expect(taskPlanStatusLabel('APPROVED')).toBe('Completed');
    expect(taskPlanStatusLabel('REJECTED')).toBe('Cancelled');
    expect(taskPlanStatusLabel('SUPERSEDED')).toBe('Cancelled');
  });
});

describe('workforceStatusClassName', () => {
  it('gives every declared label a real class — no unstyled state', () => {
    for (const label of WORKFORCE_STATUS_LABELS) {
      expect(workforceStatusClassName(label).length).toBeGreaterThan(0);
    }
  });
});
