'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/components/ui/button';

export default function NewOrganizationPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);

    const response = await fetch('/api/organizations', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name }),
    });

    const body = (await response.json().catch(() => null)) as {
      slug?: string;
      error?: { message?: string };
    } | null;

    if (!response.ok || body?.slug === undefined) {
      setError(body?.error?.message ?? 'Could not create the organization.');
      setPending(false);
      return;
    }

    router.push(`/org/${body.slug}`);
    router.refresh();
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 px-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Create an organization</h1>
        <p className="text-muted-foreground mt-1 text-sm">You will be its owner.</p>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1 text-sm">
          Organization name
          <input
            required
            minLength={2}
            maxLength={80}
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="border-input h-9 rounded-md border px-3 text-sm"
          />
        </label>

        {error !== null && (
          <p role="alert" className="text-destructive text-sm">
            {error}
          </p>
        )}

        <Button type="submit" disabled={pending}>
          {pending ? 'Creating…' : 'Create organization'}
        </Button>
      </form>
    </main>
  );
}
