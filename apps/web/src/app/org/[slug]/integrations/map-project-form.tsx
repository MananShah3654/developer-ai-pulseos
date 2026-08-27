'use client';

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
      <p className="text-muted-foreground text-sm">Create a project before mapping it to Jira.</p>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-wrap items-center gap-2">
      <select
        value={projectId}
        onChange={(event) => setProjectId(event.target.value)}
        className="border-input h-9 rounded-md border px-3 text-sm"
      >
        {projects.map((project) => (
          <option key={project.id} value={project.id}>
            {project.name}
          </option>
        ))}
      </select>

      <input
        type="text"
        required
        placeholder="Jira project key, e.g. JHAX"
        value={jiraProjectKey}
        onChange={(event) => setJiraProjectKey(event.target.value.toUpperCase())}
        className="border-input h-9 rounded-md border px-3 text-sm"
      />

      <Button type="submit" disabled={pending}>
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
