import { listProjects, listWorkItems } from '@pulseos/application';
import { can } from '@pulseos/auth';
import {
  isTerminal,
  type TenantContext,
  type WorkItem,
  type WorkItemStatus,
} from '@pulseos/domain';
import Link from 'next/link';

import { getServiceDeps } from '@/server/deps';
import { requireTenantContext } from '@/server/request-context';

/**
 * Role-aware overview (§33, §34, §45).
 *
 * Owner/manager roles get an organization-wide picture; delivery roles get
 * their own work first. Both are built from the same WorkItem data — the
 * difference is framing, not a separate data model.
 *
 * The branch is on a permission, not a role name, so a role that gains
 * oversight permissions gains the oversight view without editing this file.
 */
export default async function OrganizationPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { ctx, organization } = await requireTenantContext(slug);

  if (!can(ctx, 'work.read')) {
    return (
      <main className="flex flex-col gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{organization.name}</h1>
        <p className="text-muted-foreground text-sm">
          You have read access to this organization. Work items are not shared with your role.
        </p>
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

/** Owner / Manager / Product Owner: the whole organization at a glance. */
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
  const critical = open.filter((item) => item.priority === 'CRITICAL');
  const blocked = open.filter((item) => item.status === 'BLOCKED');
  const unassigned = open.filter((item) => item.assigneeId === null);

  return (
    <main className="flex flex-col gap-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{organizationName}</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          {projects.length} project{projects.length === 1 ? '' : 's'} · {open.length} open item
          {open.length === 1 ? '' : 's'}
        </p>
      </div>

      <section className="grid gap-3 sm:grid-cols-3">
        <Stat label="Critical open" value={critical.length} tone="destructive" />
        <Stat label="Blocked" value={blocked.length} tone="destructive" />
        <Stat label="Unassigned" value={unassigned.length} tone="muted" />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">By status</h2>

        {items.length === 0 ? (
          <EmptyState slug={slug} />
        ) : (
          <ul className="divide-y rounded-md border text-sm">
            {[...counts.entries()].map(([status, count]) => (
              <li key={status} className="flex items-center justify-between px-4 py-2">
                <span>{formatStatus(status)}</span>
                <span className="text-muted-foreground tabular-nums">{count}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {critical.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-medium">Needs attention</h2>
          <WorkItemList slug={slug} items={[...critical, ...blocked].slice(0, 10)} />
        </section>
      )}
    </main>
  );
}

/** Developer / QA: your own work, nothing else competing for attention. */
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
    <main className="flex flex-col gap-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Your work</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          {organizationName} · {active.length} active, {done.length} completed
        </p>
      </div>

      {active.length === 0 && done.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          Nothing is assigned to you yet. Anything you pick up will show here.
        </p>
      ) : (
        <>
          <Section title="In progress" items={inProgress} slug={slug} />
          <Section title="Blocked" items={blocked} slug={slug} />
          <Section title="Up next" items={queued} slug={slug} />
        </>
      )}
    </main>
  );
}

function Section({
  title,
  items,
  slug,
}: {
  title: string;
  items: readonly WorkItem[];
  slug: string;
}) {
  if (items.length === 0) return null;

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-medium">{title}</h2>
      <WorkItemList slug={slug} items={items} />
    </section>
  );
}

function WorkItemList({ slug, items }: { slug: string; items: readonly WorkItem[] }) {
  return (
    <ul className="divide-y rounded-md border text-sm">
      {items.map((item) => (
        <li key={item.id}>
          <Link
            href={`/org/${slug}/work#${item.id}`}
            className="hover:bg-accent flex items-center justify-between gap-4 px-4 py-2"
          >
            <span className="truncate">{item.title}</span>
            <span className="text-muted-foreground shrink-0 text-xs">
              {item.priority} · {formatStatus(item.status)}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: 'destructive' | 'muted';
}) {
  return (
    <div className="rounded-md border px-4 py-3">
      <div className="text-muted-foreground text-xs">{label}</div>
      <div
        className={`mt-1 text-2xl font-semibold tabular-nums ${
          tone === 'destructive' && value > 0 ? 'text-destructive' : ''
        }`}
      >
        {value}
      </div>
    </div>
  );
}

function EmptyState({ slug }: { slug: string }) {
  return (
    <p className="text-muted-foreground text-sm">
      No work items yet.{' '}
      <Link href={`/org/${slug}/projects`} className="underline underline-offset-4">
        Create a project
      </Link>{' '}
      to get started.
    </p>
  );
}

function formatStatus(status: WorkItemStatus): string {
  return status === 'READY_FOR_QA' ? 'Ready for QA' : status.toLowerCase().replaceAll('_', ' ');
}
