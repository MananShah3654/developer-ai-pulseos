import { listRequirementsForProject, listWorkItems } from '@pulseos/application';
import { can } from '@pulseos/auth';
import { rankWorkItemsForDeveloper, type WorkItemStatus } from '@pulseos/domain';
import { ArrowRight, BrainCircuit, Clock3, Layers3, Sparkles, Target } from 'lucide-react';
import Link from 'next/link';

import { getServiceDeps } from '@/server/deps';
import { requireTenantContext } from '@/server/request-context';

export const dynamic = 'force-dynamic';

const WORK_MEMORY_SIZE = 5;

export default async function FocusCockpitPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { ctx } = await requireTenantContext(slug);
  const deps = getServiceDeps();
  const now = deps.clock.now();

  const mine = await listWorkItems(deps, ctx, { assigneeId: ctx.userId });
  const ranked = rankWorkItemsForDeveloper(mine, now);
  const byId = new Map(mine.map((item) => [item.id, item]));

  const [focusRecommendation, ...restRecommendations] = ranked;
  const focusItem =
    focusRecommendation === undefined ? null : (byId.get(focusRecommendation.workItemId) ?? null);

  const workMemory = [...mine]
    .filter((item) => item.id !== focusItem?.id)
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
    .slice(0, WORK_MEMORY_SIZE);

  const requirements =
    focusItem !== null && can(ctx, 'requirement.read')
      ? await listRequirementsForProject(deps, ctx, focusItem.projectId)
      : [];
  const relevantRequirement = [...requirements].sort(
    (a, b) => b.updatedAt.getTime() - a.updatedAt.getTime(),
  )[0];

  if (ranked.length === 0) {
    return (
      <main className="flex flex-col gap-4">
        <section className="shell-panel p-8">
          <h1 className="text-3xl font-semibold tracking-tight text-slate-950">Your focus</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">
            Nothing is assigned to you yet. As soon as work is picked up, this page becomes your
            personal cockpit.
          </p>
        </section>
      </main>
    );
  }

  return (
    <main className="flex flex-col gap-6">
      {focusItem !== null && focusRecommendation !== undefined && (
        <section className="shell-panel-strong grid gap-6 p-8 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="space-y-4">
            <div className="eyebrow">
              <Target className="size-4" />
              Your top focus
            </div>
            <div className="space-y-3">
              <Link
                href={`/org/${slug}/work#${focusItem.id}`}
                className="inline-flex items-center gap-2 text-4xl font-semibold tracking-tight text-slate-950 hover:text-sky-800"
              >
                {focusItem.title}
                <ArrowRight className="size-5" />
              </Link>
              <p className="max-w-2xl text-base leading-7 text-slate-600">
                Keep this work moving first. The recommendation below comes from the priority engine
                and keeps today anchored on what matters most.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {focusRecommendation.reasons.map((reason) => (
                <span
                  key={reason}
                  className="rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-medium text-sky-700"
                >
                  {reason}
                </span>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <MetricTile label="Priority" value={focusItem.priority} icon={Sparkles} />
            <MetricTile label="Status" value={formatStatus(focusItem.status)} icon={Clock3} />
            <MetricTile label="Queue size" value={`${restRecommendations.length}`} icon={Layers3} />
            <MetricTile label="AI teammate" value="Ready soon" icon={BrainCircuit} />
          </div>
        </section>
      )}

      <section className="grid gap-5 xl:grid-cols-[1.1fr_0.9fr]">
        <Section title="Ordered day" subtitle="A clear next-up list after your current focus.">
          <ol className="space-y-3">
            {restRecommendations.map((rec) => {
              const item = byId.get(rec.workItemId);
              if (item === undefined) return null;

              return (
                <li key={rec.workItemId}>
                  <Link
                    href={`/org/${slug}/work#${item.id}`}
                    className="group flex items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white/85 px-4 py-4 transition hover:-translate-y-0.5 hover:border-sky-200 hover:shadow-lg"
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-500">
                        {rec.rank}
                      </span>
                      <span className="truncate font-medium text-slate-900">{item.title}</span>
                    </span>
                    <span className="shrink-0 text-sm text-slate-500">
                      {rec.reasons[0] ?? formatStatus(item.status)}
                    </span>
                  </Link>
                </li>
              );
            })}
            {restRecommendations.length === 0 && (
              <li className="rounded-2xl border border-dashed border-slate-300 px-4 py-6 text-sm text-slate-600">
                Nothing else is queued right now. This is your full working set.
              </li>
            )}
          </ol>
        </Section>

        <Section title="Work memory" subtitle="Recently touched work so context stays close.">
          {workMemory.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-300 px-4 py-6 text-sm text-slate-600">
              No other recent activity yet.
            </p>
          ) : (
            <ul className="space-y-3">
              {workMemory.map((item) => (
                <li key={item.id}>
                  <Link
                    href={`/org/${slug}/work#${item.id}`}
                    className="group flex items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white/85 px-4 py-4 transition hover:-translate-y-0.5 hover:border-sky-200 hover:shadow-lg"
                  >
                    <span className="truncate font-medium text-slate-900">{item.title}</span>
                    <span className="shrink-0 text-sm text-slate-500">
                      {formatStatus(item.status)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </section>

      <section className="grid gap-5 xl:grid-cols-2">
        <Section title="Relevant requirement" subtitle="Most recent project context near your focus item.">
          {relevantRequirement === undefined ? (
            <p className="rounded-2xl border border-dashed border-slate-300 px-4 py-6 text-sm leading-6 text-slate-600">
              No requirements are recorded for this project yet. Work items are not linked to
              specific requirements yet, but this panel is ready for that traceability.
            </p>
          ) : (
            <div className="rounded-2xl border border-slate-200/80 bg-white/85 px-4 py-5">
              <p className="font-semibold text-slate-950">{relevantRequirement.title}</p>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                Most recently updated requirement in this project.
              </p>
            </div>
          )}
        </Section>

        <Section
          title="Coming online"
          subtitle="Signals already designed into the product surface for future milestones."
        >
          <div className="grid gap-3">
            {[
              'Meeting evidence tied back to why work was created.',
              'Code signals from commits, pull requests, and review state.',
              'AI teammate assistance scoped to your active work.',
            ].map((item) => (
              <div
                key={item}
                className="rounded-2xl border border-slate-200/80 bg-white/85 px-4 py-4 text-sm leading-6 text-slate-600"
              >
                {item}
              </div>
            ))}
          </div>
        </Section>
      </section>
    </main>
  );
}

function Section({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <section className="shell-panel p-6">
      <h2 className="text-xl font-semibold text-slate-950">{title}</h2>
      <p className="mt-1 text-sm leading-6 text-slate-500">{subtitle}</p>
      <div className="mt-5">{children}</div>
    </section>
  );
}

function MetricTile({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-[1.4rem] border border-white/70 bg-white/80 p-5 shadow-sm">
      <span className="rounded-2xl bg-slate-100 p-3 text-slate-700">
        <Icon className="size-4" />
      </span>
      <p className="mt-4 text-sm font-medium text-slate-500">{label}</p>
      <p className="mt-2 text-xl font-semibold text-slate-950">{value}</p>
    </div>
  );
}

function formatStatus(status: WorkItemStatus): string {
  if (status === 'READY_FOR_QA') return 'Ready for QA';

  return status
    .toLowerCase()
    .split('_')
    .map((part) => part[0]!.toUpperCase() + part.slice(1))
    .join(' ');
}
