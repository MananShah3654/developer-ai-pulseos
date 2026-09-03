import {
  assignWorkItemForContext,
  changePriority,
  changeWorkItemStatus,
  getWorkItem,
  recordTestRunForContext,
} from '@pulseos/application';
import { isPriority, isWorkItemStatus } from '@pulseos/domain';
import { validationError } from '@pulseos/shared';
import { NextResponse } from 'next/server';

import { withErrorHandling } from '@/server/api-error';
import { getServiceDeps } from '@/server/deps';
import { enforceRateLimit } from '@/server/rate-limit';
import { requireTenantContext } from '@/server/request-context';

import { serializeWorkItem } from '../serialize';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteParams {
  params: Promise<{ slug: string; workItemId: string }>;
}

export const GET = withErrorHandling(async (_request: Request, { params }: RouteParams) => {
  const { slug, workItemId } = await params;
  const { ctx } = await requireTenantContext(slug);

  const workItem = await getWorkItem(getServiceDeps(), ctx, workItemId);

  return NextResponse.json(serializeWorkItem(workItem));
});

/**
 * Applies one change to a work item.
 *
 * Status, priority, and assignee are separate permissions (§9), so the
 * request must name exactly one of them. Accepting several at once would let
 * a caller with only one of the three ride along on a permitted field.
 */
export const PATCH = withErrorHandling(async (request: Request, { params }: RouteParams) => {
  const { slug, workItemId } = await params;
  const { ctx } = await requireTenantContext(slug);
  await enforceRateLimit(ctx, 'WRITE');
  const deps = getServiceDeps();

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const supplied = ['status', 'priority', 'assigneeId'].filter(
    (field) => body?.[field] !== undefined,
  );

  if (supplied.length !== 1) {
    throw validationError(
      `Expected exactly one of status, priority, assigneeId; received ${supplied.length}`,
      {
        code: 'work_item.ambiguous_update',
        userMessage: 'Change one thing at a time.',
      },
    );
  }

  const status = body?.['status'];
  const priority = body?.['priority'];
  const assigneeId = body?.['assigneeId'];

  if (status !== undefined) {
    if (!isWorkItemStatus(status)) {
      throw validationError(`Invalid status: ${JSON.stringify(status)}`, {
        code: 'work_item.status_invalid',
        userMessage: 'Choose a valid status.',
      });
    }

    // Leaving TESTING for DONE/FAILED is a real QA verdict, not just a
    // status change — recordTestRunForContext (§78, Milestone 17) does
    // both in one call, so this route branch is the one place that
    // decision is made, rather than threading a new dependency through
    // changeWorkItemStatus (used by every other status change here).
    const current = await getWorkItem(deps, ctx, workItemId);
    if (current.status === 'TESTING' && (status === 'DONE' || status === 'FAILED')) {
      const { workItem: updated } = await recordTestRunForContext(deps, ctx, {
        workItemId,
        result: status === 'DONE' ? 'PASSED' : 'FAILED',
      });
      return NextResponse.json(serializeWorkItem(updated));
    }

    // The transition table is enforced in the service; an invalid move
    // returns CONFLICT with the legal destinations.
    const updated = await changeWorkItemStatus(deps, ctx, workItemId, status);
    return NextResponse.json(serializeWorkItem(updated));
  }

  if (priority !== undefined) {
    if (!isPriority(priority)) {
      throw validationError(`Invalid priority: ${JSON.stringify(priority)}`, {
        code: 'work_item.priority_invalid',
        userMessage: 'Choose a valid priority.',
      });
    }

    const updated = await changePriority(deps, ctx, workItemId, priority);
    return NextResponse.json(serializeWorkItem(updated));
  }

  if (assigneeId !== null && typeof assigneeId !== 'string') {
    throw validationError('assigneeId must be a string or null', {
      code: 'work_item.assignee_invalid',
    });
  }

  const updated = await assignWorkItemForContext(deps, ctx, workItemId, assigneeId);

  return NextResponse.json(serializeWorkItem(updated));
});
