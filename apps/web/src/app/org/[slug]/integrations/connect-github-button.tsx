'use client';

import { GitFork } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/components/ui/button';

export function ConnectGitHubButton({ slug }: { slug: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleConnect() {
    setPending(true);
    setError(null);

    const response = await fetch(`/api/org/${slug}/github/connect`, { method: 'POST' });
    const body = (await response.json().catch(() => null)) as {
      mock?: boolean;
      installUrl?: string;
      error?: { message?: string };
    } | null;

    if (!response.ok) {
      setError(body?.error?.message ?? 'Could not connect GitHub.');
      setPending(false);
      return;
    }

    if (body?.mock === false && body.installUrl !== undefined) {
      window.location.href = body.installUrl;
      return;
    }

    router.refresh();
    setPending(false);
  }

  return (
    <div className="flex flex-col gap-2">
      <Button type="button" onClick={handleConnect} disabled={pending} className="rounded-xl">
        <GitFork className="size-4" />
        {pending ? 'Connecting…' : 'Connect GitHub'}
      </Button>
      {error !== null && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
    </div>
  );
}
