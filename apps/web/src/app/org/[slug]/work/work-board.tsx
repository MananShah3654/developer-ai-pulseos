'use client';

import type { Priority, WorkItemStatus, WorkItemType } from '@pulseos/domain';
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

/**
 * The work list.
 *
 * The status control offers only `allowedTransitions`, which the server
 * computed from the same table it enforces — the client never carries its own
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

  const visible = showMineOnly ? items.filter((item) => item.assigneeId === currentUserId) : items;

  return (
    <main className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Work</h1>

        <div className="flex items-center gap-3">
          <label className="text-muted-foreground flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={showMineOnly}
              onChange={(event) => setShowMineOnly(event.target.checked)}
            />
            Only mine
          </label>

          {canCreate && projects.length > 0 && <NewWorkItem slug={slug} projects={projects} />}
        </div>
      </div>

      {error !== null && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}

      {visible.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          {showMineOnly ? 'Nothing is assigned to you.' : 'No work items yet.'}
        </p>
      ) : (
        <ul className="divide-y rounded-md border text-sm">
          {visible.map((item) => (
            <li
              key={item.id}
              id={item.id}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
            >
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{item.title}</div>
                <div className="text-muted-foreground text-xs">
                  {item.type} · {item.priority} · {formatStatus(item.status)}
                </div>
              </div>

              {canChangeStatus && (
                <select
                  aria-label={`Change status of ${item.title}`}
                  className="border-input h-8 rounded-md border px-2 text-sm"
                  disabled={busyId === item.id}
                  value=""
                  onChange={(event) => {
                    const next = event.target.value;
                    if (next.length > 0) void changeStatus(item.id, next as WorkItemStatus);
                  }}
                >
                  <option value="">{busyId === item.id ? 'Saving…' : 'Move to…'}</option>
                  {item.allowedTransitions.map((status) => (
                    <option key={status} value={status}>
                      {formatStatus(status)}
                    </option>
                  ))}
                </select>
              )}
            </li>
          ))}
        </ul>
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
      <Button size="sm" onClick={() => setOpen(true)}>
        New item
      </Button>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-wrap items-center gap-2">
      <input
        required
        minLength={3}
        placeholder="What needs doing?"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        className="border-input h-8 min-w-56 rounded-md border px-2 text-sm"
      />

      <select
        value={projectId}
        onChange={(event) => setProjectId(event.target.value)}
        className="border-input h-8 rounded-md border px-2 text-sm"
      >
        {projects.map((project) => (
          <option key={project.id} value={project.id}>
            {project.name}
          </option>
        ))}
      </select>

      <Button type="submit" size="sm" disabled={pending}>
        {pending ? 'Adding…' : 'Add'}
      </Button>

      {error !== null && (
        <p role="alert" className="text-destructive w-full text-sm">
          {error}
        </p>
      )}
    </form>
  );
}

function formatStatus(status: WorkItemStatus): string {
  return status === 'READY_FOR_QA' ? 'Ready for QA' : status.toLowerCase().replaceAll('_', ' ');
}
