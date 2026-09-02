import { listProjects, listWorkItems } from '@pulseos/application';
import { can } from '@pulseos/auth';
import {
  isTerminal,
  type TenantContext,
  type WorkItem,
  type WorkItemStatus,
} from '@pulseos/domain';
import {
  AlertTriangle,
  ArrowRight,
  BriefcaseBusiness,
  CircleOff,
  Clock3,
  FolderKanban,
  ListTodo,
  Target,
} from 'lucide-react';
import Link from 'next/link';

import { getServiceDeps } from '@/server/deps';
import { requireTenantContext } from '@/server/request-context';

export default async function OrganizationPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { ctx, organization } = await requireTenantContext(slug);

  if (!can(ctx, 'work.read')) {
    return (
      <main className="flex flex-col gap-4">
        <section className="shell-panel p-8">
          <h1 className="text-3xl font-semibold tracking-tight text-slate-950">
            {organization.name}
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">
            You have access to this organization, but work items are not shared with your role.
          </p>
        </section>
      </main>
    );
  }

  const oversight = can(ctx, 'work.change_priority');

  return oversight ? (
    <OversightView slug={slug} organizationName={organization.name} ctx={ctx} />
  ) : (
    <FocusView slug={slug} organizationName={organization.name} ctx={ctx} />
  );
}

function statusCounts(items: readonly WorkItem[]): Map<WorkItemStatus, number> {
  const counts = new Map<WorkItemStatus, number>();

  for (const item of items) {
    counts.set(item.status, (counts.get(item.status) ?? 0) + 1);
  }

  return counts;
}

async function OversightView({
  slug,
  organizationName,
  ctx,
}: {
  slug: string;
  organizationName: string;
  ctx: TenantContext;
}) {
  const deps = getServiceDeps();
  const [items, projects] = await Promise.all([listWorkItems(deps, ctx), listProjects(deps, ctx)]);

  const counts = statusCounts(items);
  const open = items.filter((item) => !isTerminal(item.status));
  const done = items.filter((item) => item.status === 'DONE');
  const critical = open.filter((item) => item.priority === 'CRITICAL');
  const blocked = open.filter((item) => item.status === 'BLOCKED');
  const unassigned = open.filter((item) => item.assigneeId === null);
  const review = open.filter(
    (item) => item.status === 'IN_REVIEW' || item.status === 'READY_FOR_QA' || item.status === 'TESTING',
  );

  return (
    <main className="flex flex-col gap-6">
      <section className="shell-panel-strong grid gap-6 p-8 lg:grid-cols-[1.2fr_0.8fr]">
        <div className="space-y-4">
          <div className="eyebrow">
            <BriefcaseBusiness className="size-4" />
            Organization overview
          </div>
          <div className="space-y-3">
            <h1 className="text-4xl font-semibold tracking-tight text-balance text-slate-950">
              {organizationName}
            </h1>
            <p className="max-w-2xl text-base leading-7 text-slate-600">
              A delivery view for leads who need quick answers: what is blocked, what is critical,
              what needs assignment, and where the team can move next.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href={`/org/${slug}/work`}
              className="inline-flex items-center gap-2 rounded-full bg-slate-950 px-4 py-2 text-sm font-medium text-white"
            >
              Open work board
              <ArrowRight className="size-4" />
            </Link>
            <Link
              href={`/org/${slug}/projects`}
              className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              View projects
            </Link>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <MetricCard icon={FolderKanban} label="Projects" value={projects.length} tone="neutral" />
          <MetricCard icon={ListTodo} label="Open work" value={open.length} tone="neutral" />
          <MetricCard icon={AlertTriangle} label="Critical" value={critical.length} tone="warning" />
          <MetricCard icon={CircleOff} label="Blocked" value={blocked.length} tone="warning" />
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <MetricTile label="Ready for review" value={review.length} note="Items close to handoff or validation." />
        <MetricTile label="Unassigned" value={unassigned.length} note="Open work that needs an owner." />
        <MetricTile label="Completed" value={done.length} note="Finished work already cleared out of the flow." />
        <MetricTile label="Status buckets" value={counts.size} note="Distinct workflow states currently in use." />
      </section>

      <section className="grid gap-5 xl:grid-cols-[0.95fr_1.05fr]">
        <section className="shell-panel p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold text-slate-950">Execution flow</h2>
              <p className="mt-1 text-sm text-slate-500">
                Scan where work is accumulating across the delivery pipeline.
              </p>
            </div>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
              {items.length} total items
            </span>
          </div>

          {items.length === 0 ? (
            <EmptyState slug={slug} />
          ) : (
            <div className="mt-5 space-y-3">
              {orderedStatuses
                .map((status) => ({ status, count: counts.get(status) ?? 0 }))
                .filter((entry) => entry.count > 0)
                .map((entry) => (
                  <div
                    key={entry.status}
                    className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white/80 px-4 py-3"
                  >
                    <span className="font-medium text-slate-800">{formatStatus(entry.status)}</span>
                    <span className="text-sm font-semibold text-slate-500">{entry.count}</span>
                  </div>
                ))}
            </div>
          )}
        </section>

        <section className="shell-panel p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold text-slate-950">Needs attention</h2>
              <p className="mt-1 text-sm text-slate-500">
                The fastest way to lower delivery risk right now.
              </p>
            </div>
            <Target className="size-5 text-sky-700" />
          </div>

          {critical.length + blocked.length + unassigned.length === 0 ? (
            <p className="mt-5 rounded-2xl border border-dashed border-slate-300 px-4 py-6 text-sm text-slate-600">
              No urgent hotspots right now. The team is moving cleanly.
            </p>
          ) : (
            <div className="mt-5 grid gap-4">
              <WorkItemList
                slug={slug}
                title="Critical or blocked"
                items={[...critical, ...blocked].slice(0, 8)}
              />
              <WorkItemList slug={slug} title="Unassigned work" items={unassigned.slice(0, 6)} />
            </div>
          )}
        </section>
      </section>
    </main>
  );
}

async function FocusView({
  slug,
  organizationName,
  ctx,
}: {
  slug: string;
  organizationName: string;
  ctx: TenantContext;
}) {
  const deps = getServiceDeps();

  const mine = await listWorkItems(deps, ctx, { assigneeId: ctx.userId });
  const active = mine.filter((item) => !isTerminal(item.status));
  const done = mine.filter((item) => item.status === 'DONE');
  const inProgress = active.filter((item) => item.status === 'IN_PROGRESS');
  const blocked = active.filter((item) => item.status === 'BLOCKED');
  const queued = active.filter(
    (item) => item.status !== 'IN_PROGRESS' && item.status !== 'BLOCKED',
  );

  return (
    <main className="flex flex-col gap-6">
      <section className="shell-panel-strong grid gap-6 p-8 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="space-y-4">
          <div className="eyebrow">
            <Target className="size-4" />
            Personal delivery cockpit
          </div>
          <div className="space-y-3">
            <h1 className="text-4xl font-semibold tracking-tight text-balance text-slate-950">
              Focus work for {organizationName}
            </h1>
            <p className="max-w-2xl text-base leading-7 text-slate-600">
              Keep today simple: know what is active, what is blocked, and what is next without
              digging through every team queue.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href={`/org/${slug}/focus`}
              className="inline-flex items-center gap-2 rounded-full bg-slate-950 px-4 py-2 text-sm font-medium text-white"
            >
              Open my focus
              <ArrowRight className="size-4" />
            </Link>
            <Link
              href={`/org/${slug}/work`}
              className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              Browse work board
            </Link>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <MetricCard icon={ListTodo} label="Active" value={active.length} tone="neutral" />
          <MetricCard icon={Clock3} label="In progress" value={inProgress.length} tone="neutral" />
          <MetricCard icon={CircleOff} label="Blocked" value={blocked.length} tone="warning" />
          <MetricCard icon={Target} label="Completed" value={done.length} tone="neutral" />
        </div>
      </section>

      {active.length === 0 && done.length === 0 ? (
        <section className="shell-panel p-8">
          <p className="text-sm leading-6 text-slate-600">
            Nothing is assigned to you yet. As soon as work is picked up, this page becomes your
            personal cockpit.
          </p>
        </section>
      ) : (
        <section className="grid gap-5 xl:grid-cols-3">
          <WorkItemList slug={slug} title="In progress" items={inProgress} />
          <WorkItemList slug={slug} title="Blocked" items={blocked} />
          <WorkItemList slug={slug} title="Up next" items={queued} />
        </section>
      )}
    </main>
  );
}

function WorkItemList({
  slug,
  title,
  items,
}: {
  slug: string;
  title: string;
  items: readonly WorkItem[];
}) {
  return (
    <section className="shell-panel p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-semibold text-slate-950">{title}</h2>
        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
          {items.length}
        </span>
      </div>

      {items.length === 0 ? (
        <p className="mt-5 rounded-2xl border border-dashed border-slate-300 px-4 py-6 text-sm text-slate-600">
          Nothing here right now.
        </p>
      ) : (
        <ul className="mt-5 space-y-3">
          {items.map((item) => (
            <li key={item.id}>
              <Link
                href={`/org/${slug}/work#${item.id}`}
                className="group flex items-start justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white/85 px-4 py-4 transition hover:-translate-y-0.5 hover:border-sky-200 hover:shadow-lg"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold text-slate-900">{item.title}</p>
                  <p className="mt-1 text-sm text-slate-500">
                    {item.priority} priority
                    {' · '}
                    {formatStatus(item.status)}
                  </p>
                </div>
                <ArrowRight className="size-4 shrink-0 text-slate-400 transition group-hover:text-sky-600" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function MetricCard({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: number;
  tone: 'neutral' | 'warning';
}) {
  return (
    <div className="rounded-[1.4rem] border border-white/70 bg-white/80 p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <span
          className={`rounded-2xl p-3 ${
            tone === 'warning' ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-700'
          }`}
        >
          <Icon className="size-4" />
        </span>
        <span className="text-3xl font-semibold tabular-nums text-slate-950">{value}</span>
      </div>
      <p className="mt-4 text-sm font-medium text-slate-600">{label}</p>
    </div>
  );
}

function MetricTile({ label, value, note }: { label: string; value: number; note: string }) {
  return (
    <div className="metric-tile">
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className="mt-3 text-3xl font-semibold tabular-nums text-slate-950">{value}</p>
      <p className="mt-2 text-sm leading-6 text-slate-600">{note}</p>
    </div>
  );
}

function EmptyState({ slug }: { slug: string }) {
  return (
    <div className="mt-5 rounded-2xl border border-dashed border-slate-300 px-4 py-6 text-sm text-slate-600">
      No work items yet.{' '}
      <Link href={`/org/${slug}/projects`} className="font-medium text-sky-700 hover:text-sky-900">
        Create a project
      </Link>{' '}
      to get started.
    </div>
  );
}

const orderedStatuses: readonly WorkItemStatus[] = [
  'BACKLOG',
  'TODO',
  'IN_PROGRESS',
  'BLOCKED',
  'IN_REVIEW',
  'READY_FOR_QA',
  'TESTING',
  'FAILED',
  'DONE',
  'CANCELLED',
];

function formatStatus(status: WorkItemStatus): string {
  if (status === 'READY_FOR_QA') return 'Ready for QA';

  return status
    .toLowerCase()
    .split('_')
    .map((part) => part[0]!.toUpperCase() + part.slice(1))
    .join(' ');
}
