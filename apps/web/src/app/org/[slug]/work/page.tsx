import { listProjects, listWorkItems } from '@pulseos/application';
import { can } from '@pulseos/auth';
import { allowedTransitionsFrom } from '@pulseos/domain';

import { getServiceDeps } from '@/server/deps';
import { requireTenantContext } from '@/server/request-context';

import { WorkBoard } from './work-board';

export const dynamic = 'force-dynamic';

export default async function WorkPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { ctx } = await requireTenantContext(slug);
  const deps = getServiceDeps();

  // listWorkItems authorizes work.read; these two only decide what controls to
  // render, never whether the action is permitted.
  const [items, projects] = await Promise.all([
    listWorkItems(deps, ctx),
    can(ctx, 'project.read') ? listProjects(deps, ctx) : Promise.resolve([]),
  ]);

  return (
    <WorkBoard
      slug={slug}
      currentUserId={ctx.userId}
      canChangeStatus={can(ctx, 'work.change_status')}
      canCreate={can(ctx, 'work.create')}
      projects={projects.map((project) => ({ id: project.id, name: project.name }))}
      items={items.map((item) => ({
        id: item.id,
        title: item.title,
        status: item.status,
        priority: item.priority,
        type: item.type,
        assigneeId: item.assigneeId,
        allowedTransitions: [...allowedTransitionsFrom(item.status)],
      }))}
    />
  );
}
