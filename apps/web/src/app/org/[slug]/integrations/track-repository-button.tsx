'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/components/ui/button';

export function TrackRepositoryButton({
  slug,
  owner,
  name,
  defaultBranch,
  url,
}: {
  slug: string;
  owner: string;
  name: string;
  defaultBranch: string;
  url: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleTrack() {
    setPending(true);
    setError(null);

    const response = await fetch(`/api/org/${slug}/github/repositories`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ owner, name, defaultBranch, url }),
    });

    const body = (await response.json().catch(() => null)) as {
      error?: { message?: string };
    } | null;

    if (!response.ok) {
      setError(body?.error?.message ?? 'Could not track this repository.');
      setPending(false);
      return;
    }

    router.refresh();
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        type="button"
        size="sm"
        onClick={handleTrack}
        disabled={pending}
        className="rounded-xl"
      >
        {pending ? 'Tracking…' : 'Track'}
      </Button>
      {error !== null && (
        <p role="alert" className="text-destructive text-xs">
          {error}
        </p>
      )}
    </div>
  );
}
