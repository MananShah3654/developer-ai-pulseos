'use client';

import { ArrowRightLeft } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/components/ui/button';

export function MapProjectForm({
  slug,
  projects,
}: {
  slug: string;
  projects: readonly { id: string; name: string }[];
}) {
  const router = useRouter();
  const [projectId, setProjectId] = useState(projects[0]?.id ?? '');
  const [jiraProjectKey, setJiraProjectKey] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);

    const response = await fetch(`/api/org/${slug}/jira/mappings`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ projectId, jiraProjectKey }),
    });

    const body = (await response.json().catch(() => null)) as {
      error?: { message?: string };
    } | null;

    if (!response.ok) {
      setError(body?.error?.message ?? 'Could not map this project.');
      setPending(false);
      return;
    }

    setJiraProjectKey('');
    setPending(false);
    router.refresh();
  }

  if (projects.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/80 px-4 py-6 text-sm text-slate-600">
        Create a project before mapping it to Jira.
      </p>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-wrap items-end gap-3">
      <label className="flex flex-col gap-2 text-sm font-medium text-slate-700">
        Project
        <select
          value={projectId}
          onChange={(event) => setProjectId(event.target.value)}
          className="border-input h-11 min-w-[10rem] rounded-xl border bg-white px-3 text-sm outline-none transition focus:border-sky-300 focus:ring-4 focus:ring-sky-100"
        >
          {projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.name}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-2 text-sm font-medium text-slate-700">
        Jira project key
        <input
          type="text"
          required
          placeholder="e.g. JHAX"
          value={jiraProjectKey}
          onChange={(event) => setJiraProjectKey(event.target.value.toUpperCase())}
          className="border-input h-11 rounded-xl border bg-white px-3 text-sm outline-none transition focus:border-sky-300 focus:ring-4 focus:ring-sky-100"
        />
      </label>

      <Button type="submit" disabled={pending} className="h-11 rounded-xl">
        <ArrowRightLeft className="size-4" />
        {pending ? 'Mapping…' : 'Map project'}
      </Button>

      {error !== null && (
        <p role="alert" className="text-destructive w-full text-sm">
          {error}
        </p>
      )}
    </form>
  );
}
