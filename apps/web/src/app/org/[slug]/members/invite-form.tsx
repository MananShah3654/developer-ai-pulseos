'use client';

import { ROLES } from '@pulseos/domain';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/components/ui/button';

export function InviteForm({ slug }: { slug: string }) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<string>('DEVELOPER');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [acceptUrl, setAcceptUrl] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setAcceptUrl(null);

    const response = await fetch(`/api/org/${slug}/invitations`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, role }),
    });

    const body = (await response.json().catch(() => null)) as {
      acceptUrl?: string;
      error?: { message?: string };
    } | null;

    if (!response.ok) {
      setError(body?.error?.message ?? 'Could not send the invitation.');
      setPending(false);
      return;
    }

    setAcceptUrl(body?.acceptUrl ?? null);
    setEmail('');
    setPending(false);
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <input
          type="email"
          required
          placeholder="person@example.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="border-input h-11 min-w-56 flex-1 rounded-xl border bg-white px-3 text-sm outline-none transition focus:border-sky-300 focus:ring-4 focus:ring-sky-100"
        />

        <select
          value={role}
          onChange={(event) => setRole(event.target.value)}
          className="border-input h-11 rounded-xl border bg-white px-3 text-sm outline-none transition focus:border-sky-300 focus:ring-4 focus:ring-sky-100"
        >
          {ROLES.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>

        <Button type="submit" className="h-11 rounded-xl" disabled={pending}>
          {pending ? 'Inviting…' : 'Invite'}
        </Button>
      </div>

      {error !== null && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}

      {acceptUrl !== null && (
        <p className="text-muted-foreground text-sm">
          No mail is sent yet — share this link with them:{' '}
          <code className="text-foreground break-all">{acceptUrl}</code>
        </p>
      )}
    </form>
  );
}
