'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/components/ui/button';

export function DisconnectJiraButton({ slug }: { slug: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDisconnect() {
    setPending(true);
    setError(null);

    const response = await fetch(`/api/org/${slug}/jira/connect`, { method: 'DELETE' });
    const body = (await response.json().catch(() => null)) as {
      error?: { message?: string };
    } | null;

    if (!response.ok) {
      setError(body?.error?.message ?? 'Could not disconnect Jira.');
      setPending(false);
      return;
    }

    router.refresh();
    setPending(false);
  }

  return (
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={handleDisconnect}
        disabled={pending}
        className="rounded-xl bg-white"
      >
        {pending ? 'Disconnecting…' : 'Disconnect'}
      </Button>
      {error !== null && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
    </div>
  );
}
