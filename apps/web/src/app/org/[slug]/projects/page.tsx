import { listProjects, listWorkItems } from '@pulseos/application';
import { can } from '@pulseos/auth';
import { isTerminal } from '@pulseos/domain';

import { getServiceDeps } from '@/server/deps';
import { requireTenantContext } from '@/server/request-context';

import { NewProjectForm } from './new-project-form';
import { SeedDemoButton } from './seed-demo-button';

export const dynamic = 'force-dynamic';

export default async function ProjectsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { ctx } = await requireTenantContext(slug);
  const deps = getServiceDeps();

  const [projects, items] = await Promise.all([
    listProjects(deps, ctx),
    can(ctx, 'work.read') ? listWorkItems(deps, ctx) : Promise.resolve([]),
  ]);

  const openByProject = new Map<string, number>();

  for (const item of items) {
    if (isTerminal(item.status)) continue;
    openByProject.set(item.projectId, (openByProject.get(item.projectId) ?? 0) + 1);
  }

  const mayCreate = can(ctx, 'project.create');

  return (
    <main className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Projects</h1>
        {mayCreate && <NewProjectForm slug={slug} />}
      </div>

      {projects.length === 0 ? (
        <div className="flex flex-col items-start gap-3">
          <p className="text-muted-foreground text-sm">No projects yet.</p>
          {mayCreate && <SeedDemoButton slug={slug} />}
        </div>
      ) : (
        <ul className="divide-y rounded-md border text-sm">
          {projects.map((project) => (
            <li key={project.id} className="flex items-center justify-between gap-4 px-4 py-3">
              <div className="min-w-0">
                <div className="font-medium">
                  {project.name}{' '}
                  <span className="text-muted-foreground font-normal">({project.key})</span>
                </div>
                {project.description !== null && (
                  <div className="text-muted-foreground truncate text-xs">
                    {project.description}
                  </div>
                )}
              </div>

              <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
                {openByProject.get(project.id) ?? 0} open
              </span>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
