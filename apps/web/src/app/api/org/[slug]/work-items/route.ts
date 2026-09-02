import { createWorkItemForContext, listWorkItems } from '@pulseos/application';
import { isPriority, isWorkItemStatus, isWorkItemType } from '@pulseos/domain';
import { validationError } from '@pulseos/shared';
import { NextResponse } from 'next/server';

import { withErrorHandling } from '@/server/api-error';
import { getServiceDeps } from '@/server/deps';
import { enforceRateLimit } from '@/server/rate-limit';
import { requireTenantContext } from '@/server/request-context';

import { serializeWorkItem } from './serialize';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteParams {
  params: Promise<{ slug: string }>;
}

export const GET = withErrorHandling(async (request: Request, { params }: RouteParams) => {
  const { slug } = await params;
  const { ctx } = await requireTenantContext(slug);

  const url = new URL(request.url);
  const projectId = url.searchParams.get('projectId');
  const assigneeId = url.searchParams.get('assigneeId');
  const statuses = url.searchParams.getAll('status').filter(isWorkItemStatus);

  const workItems = await listWorkItems(getServiceDeps(), ctx, {
    ...(projectId === null ? {} : { projectId }),
    // `me` saves a client from having to know its own user id.
    ...(assigneeId === null ? {} : { assigneeId: assigneeId === 'me' ? ctx.userId : assigneeId }),
    ...(statuses.length === 0 ? {} : { statuses }),
  });

  return NextResponse.json({ workItems: workItems.map(serializeWorkItem) });
});

export const POST = withErrorHandling(async (request: Request, { params }: RouteParams) => {
  const { slug } = await params;
  const { ctx } = await requireTenantContext(slug);
  await enforceRateLimit(ctx, 'WRITE');

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;

  const projectId = body?.['projectId'];
  const title = body?.['title'];
  const type = body?.['type'] ?? 'TASK';
  const priority = body?.['priority'];
  const assigneeId = body?.['assigneeId'];

  if (typeof projectId !== 'string' || typeof title !== 'string') {
    throw validationError('Request body must contain projectId and title strings', {
      code: 'work_item.fields_missing',
      userMessage: 'Choose a project and enter a title.',
    });
  }

  if (!isWorkItemType(type)) {
    throw validationError(`Invalid work item type: ${JSON.stringify(type)}`, {
      code: 'work_item.type_invalid',
      userMessage: 'Choose a valid work item type.',
    });
  }

  if (priority !== undefined && !isPriority(priority)) {
    throw validationError(`Invalid priority: ${JSON.stringify(priority)}`, {
      code: 'work_item.priority_invalid',
      userMessage: 'Choose a valid priority.',
    });
  }

  const workItem = await createWorkItemForContext(getServiceDeps(), ctx, {
    projectId,
    title,
    type,
    ...(priority === undefined ? {} : { priority }),
    ...(typeof assigneeId === 'string' ? { assigneeId } : {}),
  });

  return NextResponse.json(serializeWorkItem(workItem), { status: 201 });
});
