'use client';

import { Sparkles } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/components/ui/button';

/**
 * Adds the §59 demo project.
 *
 * The route refuses unless the Firebase emulators are configured, so this
 * button simply reports that refusal rather than hiding itself — a disabled
 * control that never explains itself is worse than an honest error.
 */
export function SeedDemoButton({ slug }: { slug: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleClick() {
    setPending(true);
    setError(null);

    const response = await fetch(`/api/org/${slug}/demo-seed`, { method: 'POST' });

    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;

      setError(body?.error?.message ?? 'Could not add demo data.');
      setPending(false);
      return;
    }

    setPending(false);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-2">
      <Button variant="outline" className="h-9 rounded-xl bg-white" onClick={handleClick} disabled={pending}>
        <Sparkles className="size-4" />
        {pending ? 'Adding demo data…' : 'Add demo data'}
      </Button>

      <p className="text-muted-foreground text-xs">
        Seeds a clearly labeled demo project. Local development only.
      </p>

      {error !== null && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
    </div>
  );
}
