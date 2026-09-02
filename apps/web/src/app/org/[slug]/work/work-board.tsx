'use client';

import type { Priority, WorkItemStatus, WorkItemType } from '@pulseos/domain';
import { ArrowRight, Filter, ListTodo, Plus, TimerReset } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/components/ui/button';

export interface BoardItem {
  id: string;
  title: string;
  status: WorkItemStatus;
  priority: Priority;
  type: WorkItemType;
  assigneeId: string | null;
  allowedTransitions: WorkItemStatus[];
}

const boardColumns = [
  {
    key: 'queue',
    title: 'Queue',
    note: 'Ready to pick up and shape.',
    statuses: ['BACKLOG', 'TODO'] as const satisfies readonly WorkItemStatus[],
  },
  {
    key: 'building',
    title: 'Building',
    note: 'Actively moving through implementation and review.',
    statuses: ['IN_PROGRESS', 'IN_REVIEW'] as const satisfies readonly WorkItemStatus[],
  },
  {
    key: 'validation',
    title: 'Validation',
    note: 'QA, testing, and failed checks that need follow-through.',
    statuses: ['READY_FOR_QA', 'TESTING', 'FAILED'] as const satisfies readonly WorkItemStatus[],
  },
  {
    key: 'watchlist',
    title: 'Watchlist',
    note: 'Blocked items plus anything already closed out.',
    statuses: ['DONE', 'CANCELLED', 'BLOCKED'] as const satisfies readonly WorkItemStatus[],
  },
] as const;

/**
 * The work list.
 *
 * The status control offers only `allowedTransitions`, which the server
 * computed from the same table it enforces - the client never carries its own
 * copy that could drift. A rejected transition still surfaces the server's
 * message rather than being assumed impossible.
 */
export function WorkBoard({
  slug,
  items,
  projects,
  currentUserId,
  canChangeStatus,
  canCreate,
}: {
  slug: string;
  items: BoardItem[];
  projects: { id: string; name: string }[];
  currentUserId: string;
  canChangeStatus: boolean;
  canCreate: boolean;
}) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showMineOnly, setShowMineOnly] = useState(false);

  async function changeStatus(id: string, status: WorkItemStatus) {
    setBusyId(id);
    setError(null);

    const response = await fetch(`/api/org/${slug}/work-items/${id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ status }),
    });

    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;

      setError(body?.error?.message ?? 'That change was rejected.');
      setBusyId(null);
      return;
    }

    setBusyId(null);
    router.refresh();
  }

  const visible = [...(showMineOnly ? items.filter((item) => item.assigneeId === currentUserId) : items)].sort(
    (a, b) => priorityRank[b.priority] - priorityRank[a.priority] || a.title.localeCompare(b.title),
  );
  const activeCount = visible.filter((item) => item.status !== 'DONE' && item.status !== 'CANCELLED').length;
  const mineCount = items.filter((item) => item.assigneeId === currentUserId).length;

  return (
    <main className="flex flex-col gap-6">
      <section className="shell-panel-strong grid gap-6 p-8 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="space-y-4">
          <div className="eyebrow">
            <ListTodo className="size-4" />
            Work command board
          </div>
          <div className="space-y-3">
            <h1 className="text-4xl font-semibold tracking-tight text-balance text-slate-950">
              Shipping work without the board chaos
            </h1>
            <p className="max-w-2xl text-base leading-7 text-slate-600">
              A delivery board designed for developers: fewer decisions hidden in dropdowns, easier
              status scanning, and quick actions exactly where work is happening.
            </p>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <MetricTile label="Visible items" value={visible.length} icon={Filter} />
          <MetricTile label="Active now" value={activeCount} icon={TimerReset} />
          <MetricTile label="Assigned to you" value={mineCount} icon={ArrowRight} />
        </div>
      </section>

      <section className="shell-panel p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-slate-950">Board controls</h2>
            <p className="mt-1 text-sm text-slate-500">
              Toggle your own queue, review fast, and create new items without leaving the board.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setShowMineOnly((value) => !value)}
              className={`inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium transition ${
                showMineOnly
                  ? 'border-sky-300 bg-sky-50 text-sky-700'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
              }`}
            >
              <Filter className="size-4" />
              {showMineOnly ? 'Showing my queue' : 'Show only my queue'}
            </button>

            {canCreate && projects.length > 0 && <NewWorkItem slug={slug} projects={projects} />}
          </div>
        </div>

        {error !== null && (
          <p role="alert" className="mt-4 text-sm text-red-600">
            {error}
          </p>
        )}
      </section>

      {visible.length === 0 ? (
        <section className="shell-panel p-8 text-sm text-slate-600">
          {showMineOnly
            ? 'Nothing is assigned to you right now.'
            : 'No work items yet. Create the first item to start the delivery flow.'}
        </section>
      ) : (
        <section className="grid gap-4 xl:grid-cols-4">
          {boardColumns.map((column) => {
            const columnItems = visible.filter((item) =>
              column.statuses.some((status) => status === item.status),
            );

            return (
              <section key={column.key} className="shell-panel flex min-h-[22rem] flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-950">{column.title}</h2>
                    <p className="mt-1 text-sm leading-6 text-slate-500">{column.note}</p>
                  </div>
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
                    {columnItems.length}
                  </span>
                </div>

                {columnItems.length === 0 ? (
                  <div className="mt-5 flex flex-1 items-center rounded-2xl border border-dashed border-slate-300 px-4 py-6 text-sm text-slate-500">
                    Nothing in this stage.
                  </div>
                ) : (
                  <div className="mt-5 flex flex-1 flex-col gap-3">
                    {columnItems.map((item) => (
                      <article
                        key={item.id}
                        id={item.id}
                        className="rounded-[1.3rem] border border-slate-200/80 bg-white/90 p-4 shadow-sm"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-slate-950">{item.title}</p>
                            <div className="mt-2 flex flex-wrap gap-2 text-xs font-medium">
                              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-600">
                                {item.type}
                              </span>
                              <span className={`rounded-full px-2.5 py-1 ${priorityClassName(item.priority)}`}>
                                {item.priority}
                              </span>
                              <span className="rounded-full bg-sky-50 px-2.5 py-1 text-sky-700">
                                {formatStatus(item.status)}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="mt-4 flex items-center justify-between gap-3">
                          <span className="text-xs text-slate-500">
                            {item.assigneeId === currentUserId
                              ? 'Assigned to you'
                              : item.assigneeId === null
                                ? 'Unassigned'
                                : 'Assigned'}
                          </span>

                          {canChangeStatus && item.allowedTransitions.length > 0 && (
                            <select
                              aria-label={`Change status of ${item.title}`}
                              className="border-input h-9 rounded-xl border bg-white px-3 text-sm text-slate-700"
                              disabled={busyId === item.id}
                              defaultValue=""
                              onChange={(event) => {
                                const next = event.target.value;
                                if (next.length > 0) void changeStatus(item.id, next as WorkItemStatus);
                                event.currentTarget.value = '';
                              }}
                            >
                              <option value="">
                                {busyId === item.id ? 'Saving...' : 'Move to...'}
                              </option>
                              {item.allowedTransitions.map((status) => (
                                <option key={status} value={status}>
                                  {formatStatus(status)}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </section>
      )}
    </main>
  );
}

function NewWorkItem({
  slug,
  projects,
}: {
  slug: string;
  projects: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [projectId, setProjectId] = useState(projects[0]?.id ?? '');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);

    const response = await fetch(`/api/org/${slug}/work-items`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ projectId, title, type: 'TASK' }),
    });

    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;

      setError(body?.error?.message ?? 'Could not create that item.');
      setPending(false);
      return;
    }

    setTitle('');
    setPending(false);
    setOpen(false);
    router.refresh();
  }

  if (!open) {
    return (
      <Button className="rounded-full" onClick={() => setOpen(true)}>
        <Plus className="size-4" />
        New item
      </Button>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-3 rounded-[1.3rem] border border-slate-200 bg-slate-50/80 p-4 md:grid-cols-[minmax(14rem,1fr)_12rem_auto]">
      <input
        required
        minLength={3}
        placeholder="What needs doing?"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        className="border-input h-10 rounded-xl border bg-white px-3 text-sm"
      />

      <select
        value={projectId}
        onChange={(event) => setProjectId(event.target.value)}
        className="border-input h-10 rounded-xl border bg-white px-3 text-sm"
      >
        {projects.map((project) => (
          <option key={project.id} value={project.id}>
            {project.name}
          </option>
        ))}
      </select>

      <div className="flex items-center gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? 'Adding...' : 'Add'}
        </Button>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>

      {error !== null && (
        <p role="alert" className="text-sm text-red-600 md:col-span-3">
          {error}
        </p>
      )}
    </form>
  );
}

function MetricTile({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: number;
}) {
  return (
    <div className="rounded-[1.4rem] border border-white/70 bg-white/80 p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <span className="rounded-2xl bg-slate-100 p-3 text-slate-700">
          <Icon className="size-4" />
        </span>
        <span className="text-3xl font-semibold tabular-nums text-slate-950">{value}</span>
      </div>
      <p className="mt-4 text-sm font-medium text-slate-600">{label}</p>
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

function priorityClassName(priority: Priority) {
  switch (priority) {
    case 'CRITICAL':
      return 'bg-red-50 text-red-700';
    case 'HIGH':
      return 'bg-amber-50 text-amber-700';
    case 'MEDIUM':
      return 'bg-sky-50 text-sky-700';
    case 'LOW':
      return 'bg-emerald-50 text-emerald-700';
  }
}

const priorityRank: Record<Priority, number> = {
  CRITICAL: 4,
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
};
