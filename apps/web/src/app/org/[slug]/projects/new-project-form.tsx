'use client';

import { Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/components/ui/button';

export function NewProjectForm({ slug }: { slug: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);

    const response = await fetch(`/api/org/${slug}/projects`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name }),
    });

    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;

      setError(body?.error?.message ?? 'Could not create that project.');
      setPending(false);
      return;
    }

    setName('');
    setPending(false);
    setOpen(false);
    router.refresh();
  }

  if (!open) {
    return (
      <Button className="h-10 rounded-xl" onClick={() => setOpen(true)}>
        <Plus className="size-4" />
        New project
      </Button>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-wrap items-start gap-2">
      <input
        required
        minLength={2}
        maxLength={80}
        placeholder="Project name"
        value={name}
        onChange={(event) => setName(event.target.value)}
        className="border-input h-10 min-w-56 rounded-xl border bg-white px-3 text-sm outline-none transition focus:border-sky-300 focus:ring-4 focus:ring-sky-100"
      />

      <Button type="submit" className="h-10 rounded-xl" disabled={pending}>
        {pending ? 'Creating…' : 'Create'}
      </Button>

      {error !== null && (
        <p role="alert" className="text-destructive w-full text-sm">
          {error}
        </p>
      )}
    </form>
  );
}
