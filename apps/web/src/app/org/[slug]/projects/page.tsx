import { listProjects, listWorkItems } from '@pulseos/application';
import { can } from '@pulseos/auth';
import { isTerminal } from '@pulseos/domain';
import { FolderKanban } from 'lucide-react';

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
      <section className="shell-panel-strong flex flex-wrap items-start justify-between gap-6 p-8">
        <div className="space-y-4">
          <div className="eyebrow">
            <FolderKanban className="size-4" />
            Project portfolio
          </div>
          <div className="space-y-3">
            <h1 className="text-4xl font-semibold tracking-tight text-balance text-slate-950">
              Projects
            </h1>
            <p className="max-w-2xl text-base leading-7 text-slate-600">
              Every workstream in this organization, with a live count of open work so you know
              where delivery is actually happening.
            </p>
          </div>
        </div>

        {mayCreate && <NewProjectForm slug={slug} />}
      </section>

      <section className="shell-panel p-6">
        {projects.length === 0 ? (
          <div className="flex flex-col items-start gap-3 rounded-2xl border border-dashed border-slate-300 bg-slate-50/80 px-4 py-6 text-sm text-slate-600">
            <p>No projects yet.</p>
            {mayCreate && <SeedDemoButton slug={slug} />}
          </div>
        ) : (
          <ul className="space-y-3">
            {projects.map((project) => (
              <li
                key={project.id}
                className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white/80 px-4 py-4"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900">
                    {project.name}{' '}
                    <span className="font-normal text-slate-500">({project.key})</span>
                  </div>
                  {project.description !== null && (
                    <div className="mt-1 truncate text-sm text-slate-500">
                      {project.description}
                    </div>
                  )}
                </div>

                <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold tabular-nums text-slate-700">
                  {openByProject.get(project.id) ?? 0} open
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
