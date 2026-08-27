import { authorize } from '@pulseos/auth';
import type { AiRepositories } from '@pulseos/database';
import type { Approval, ApprovalStatus, TenantContext } from '@pulseos/domain';
import { notFoundError } from '@pulseos/shared';

/** Read-side of the Approval Model (§23) — separate from the write path in `write-orchestrator.ts`. */

export interface ApprovalReadDeps {
  readonly ai: Pick<AiRepositories, 'approvals'>;
}

export async function listApprovals(
  deps: ApprovalReadDeps,
  ctx: TenantContext,
  status?: ApprovalStatus,
): Promise<readonly Approval[]> {
  authorize(ctx, 'approval.review');

  return deps.ai.approvals.listByOrganization(ctx, status);
}

export async function getApproval(
  deps: ApprovalReadDeps,
  ctx: TenantContext,
  approvalId: string,
): Promise<Approval> {
  authorize(ctx, 'approval.review');

  const approval = await deps.ai.approvals.findById(ctx, approvalId);

  if (approval === null) {
    throw notFoundError(`No approval ${approvalId}`, { code: 'approval.not_found' });
  }

  return approval;
}
