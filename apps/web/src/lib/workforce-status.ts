/**
 * The explicit AI work status vocabulary (§80, Milestone 19): Proposed,
 * Waiting Approval, Queued, Running, Blocked, Verifying, Completed,
 * Failed, Cancelled. A presentation-layer mapping over already-real
 * state (`AgentJob`/`CodingRun`/`TaskPlan` statuses, §75-§77) — not a
 * new persisted entity. Two labels, `Blocked` and `Verifying`, have no
 * clean 1:1 backing state on `AgentJob`/`CodingRun` today (see the doc
 * comments below); only real states map to them, nothing is invented to
 * fill the gap.
 */

export const WORKFORCE_STATUS_LABELS = [
  'Proposed',
  'Waiting Approval',
  'Queued',
  'Running',
  'Blocked',
  'Verifying',
  'Completed',
  'Failed',
  'Cancelled',
] as const;
export type WorkforceStatusLabel = (typeof WORKFORCE_STATUS_LABELS)[number];

export type AgentJobStatus =
  | 'QUEUED'
  | 'LEASED'
  | 'RUNNING'
  | 'WAITING_APPROVAL'
  | 'SUCCEEDED'
  | 'FAILED'
  | 'CANCELLED'
  | 'DEAD_LETTERED';

export function agentJobStatusLabel(status: AgentJobStatus): WorkforceStatusLabel {
  switch (status) {
    case 'QUEUED':
      return 'Queued';
    case 'LEASED':
    case 'RUNNING':
      return 'Running';
    case 'WAITING_APPROVAL':
      return 'Waiting Approval';
    case 'SUCCEEDED':
      return 'Completed';
    case 'CANCELLED':
      return 'Cancelled';
    case 'FAILED':
    case 'DEAD_LETTERED':
      return 'Failed';
  }
}

export type CodingRunStatus =
  | 'PENDING'
  | 'PROVISIONING'
  | 'RUNNING'
  | 'AWAITING_APPROVAL'
  | 'PR_PROPOSED'
  | 'FAILED'
  | 'CANCELLED'
  | 'TIMED_OUT';

export function codingRunStatusLabel(status: CodingRunStatus): WorkforceStatusLabel {
  switch (status) {
    case 'PENDING':
      return 'Queued';
    case 'PROVISIONING':
    case 'RUNNING':
      return 'Running';
    case 'AWAITING_APPROVAL':
      return 'Waiting Approval';
    case 'PR_PROPOSED':
      return 'Completed';
    case 'CANCELLED':
      return 'Cancelled';
    case 'FAILED':
    case 'TIMED_OUT':
      return 'Failed';
  }
}

export type TaskPlanStatus = 'PROPOSED' | 'APPROVED' | 'REJECTED' | 'SUPERSEDED';

export function taskPlanStatusLabel(status: TaskPlanStatus): WorkforceStatusLabel {
  switch (status) {
    case 'PROPOSED':
      return 'Proposed';
    case 'APPROVED':
      return 'Completed';
    case 'REJECTED':
    case 'SUPERSEDED':
      return 'Cancelled';
  }
}

const LABEL_CLASS_NAME: Record<WorkforceStatusLabel, string> = {
  Proposed: 'bg-slate-100 text-slate-600',
  'Waiting Approval': 'bg-amber-50 text-amber-700',
  Queued: 'bg-slate-100 text-slate-600',
  Running: 'bg-sky-50 text-sky-700',
  Blocked: 'bg-red-50 text-red-700',
  Verifying: 'bg-amber-50 text-amber-700',
  Completed: 'bg-emerald-50 text-emerald-700',
  Failed: 'bg-red-50 text-red-700',
  Cancelled: 'bg-slate-100 text-slate-500',
};

export function workforceStatusClassName(label: WorkforceStatusLabel): string {
  return LABEL_CLASS_NAME[label];
}
