'use client';

import { Workflow } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/components/ui/button';

export function ConnectJiraButton({ slug }: { slug: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleConnect() {
    setPending(true);
    setError(null);

    const response = await fetch(`/api/org/${slug}/jira/connect`, { method: 'POST' });
    const body = (await response.json().catch(() => null)) as {
      mock?: boolean;
      authorizeUrl?: string;
      error?: { message?: string };
    } | null;

    if (!response.ok) {
      setError(body?.error?.message ?? 'Could not connect Jira.');
      setPending(false);
      return;
    }

    if (body?.mock === false && body.authorizeUrl !== undefined) {
      window.location.href = body.authorizeUrl;
      return;
    }

    router.refresh();
    setPending(false);
  }

  return (
    <div className="flex flex-col gap-2">
      <Button type="button" onClick={handleConnect} disabled={pending} className="rounded-xl">
        <Workflow className="size-4" />
        {pending ? 'Connecting…' : 'Connect Jira'}
      </Button>
      {error !== null && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
    </div>
  );
}
