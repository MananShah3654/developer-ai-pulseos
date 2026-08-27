import { describe, expect, it } from 'vitest';

import { AppError } from '@pulseos/shared';

import {
  approveApproval,
  expireApproval,
  isResolved,
  markApprovalExecuted,
  rejectApproval,
  requestApproval,
} from '../approval';

const NOW = new Date('2026-01-01T00:00:00.000Z');
const LATER = new Date('2026-01-01T01:00:00.000Z');

function newApproval() {
  return requestApproval({
    id: 'appr_1',
    organizationId: 'org_a',
    actionType: 'jira.createIssue',
    requestedByAgent: 'jira-proposal',
    agentRunId: 'run_1',
    targetType: 'JiraIssue',
    payload: { summary: 'Refund fails over $10k' },
    now: NOW,
  });
}

describe('requestApproval', () => {
  it('starts PENDING and unresolved', () => {
    const approval = newApproval();

    expect(approval.status).toBe('PENDING');
    expect(isResolved(approval)).toBe(false);
    expect(approval.executedAt).toBeNull();
  });
});

describe('approveApproval / rejectApproval', () => {
  it('approves a pending approval', () => {
    const approved = approveApproval(newApproval(), 'user_manager', LATER);

    expect(approved.status).toBe('APPROVED');
    expect(approved.resolvedByUserId).toBe('user_manager');
    expect(approved.resolvedAt).toEqual(LATER);
  });

  it('rejects a pending approval', () => {
    const rejected = rejectApproval(newApproval(), 'user_manager', LATER);

    expect(rejected.status).toBe('REJECTED');
  });

  it('refuses to approve an already-resolved approval', () => {
    const approved = approveApproval(newApproval(), 'user_manager', LATER);

    expect(() => approveApproval(approved, 'user_manager', LATER)).toThrowError(AppError);
    expect(() => rejectApproval(approved, 'user_manager', LATER)).toThrowError(AppError);
  });
});

describe('expireApproval', () => {
  it('expires a pending approval with no resolver', () => {
    const expired = expireApproval(newApproval(), LATER);

    expect(expired.status).toBe('EXPIRED');
    expect(expired.resolvedByUserId).toBeNull();
  });
});

describe('markApprovalExecuted — idempotency (§50)', () => {
  it('records the execution result on an approved approval', () => {
    const approved = approveApproval(newApproval(), 'user_manager', LATER);
    const executed = markApprovalExecuted(approved, { key: 'DEMO-1' }, LATER);

    expect(executed.executedAt).toEqual(LATER);
    expect(executed.executionResult).toEqual({ key: 'DEMO-1' });
  });

  it('refuses to execute an approval that was never approved', () => {
    expect(() => markApprovalExecuted(newApproval(), { key: 'DEMO-1' }, LATER)).toThrowError(
      AppError,
    );
  });

  it('refuses a second execution of the same approval', () => {
    const approved = approveApproval(newApproval(), 'user_manager', LATER);
    const executed = markApprovalExecuted(approved, { key: 'DEMO-1' }, LATER);

    expect(() => markApprovalExecuted(executed, { key: 'DEMO-2' }, LATER)).toThrowError(AppError);
  });
});
