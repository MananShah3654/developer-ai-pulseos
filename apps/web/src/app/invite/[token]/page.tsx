'use client';

import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';

/**
 * Invitation acceptance.
 *
 * The token is only ever sent to our own API, which looks it up by hash. The
 * server additionally requires the signed-in account's email to match the
 * invited address, so opening a leaked link while signed in as someone else
 * fails.
 */
export default function AcceptInvitePage() {
  const router = useRouter();
  const params = useParams<{ token: string }>();
  const token = params.token;

  const [status, setStatus] = useState<'checking' | 'ready' | 'working' | 'error'>('checking');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const response = await fetch('/api/auth/session');
      const body = (await response.json().catch(() => null)) as { authenticated?: boolean } | null;

      if (body?.authenticated !== true) {
        router.push(`/sign-in?next=/invite/${token}`);
        return;
      }

      setStatus('ready');
    })();
  }, [router, token]);

  async function handleAccept() {
    setStatus('working');
    setError(null);

    const response = await fetch('/api/invitations/accept', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token }),
    });

    const body = (await response.json().catch(() => null)) as {
      slug?: string | null;
      error?: { message?: string };
    } | null;

    if (!response.ok) {
      setError(body?.error?.message ?? 'This invitation could not be accepted.');
      setStatus('error');
      return;
    }

    router.push(body?.slug == null ? '/' : `/org/${body.slug}`);
    router.refresh();
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-4 px-6">
      <h1 className="text-2xl font-semibold tracking-tight">Join organization</h1>

      {status === 'checking' ? (
        <p className="text-muted-foreground text-sm">Checking…</p>
      ) : (
        <>
          <p className="text-muted-foreground text-sm">
            Accepting will add you to the organization with the role you were invited for.
          </p>

          {error !== null && (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          )}

          <Button onClick={handleAccept} disabled={status === 'working'}>
            {status === 'working' ? 'Joining…' : 'Accept invitation'}
          </Button>
        </>
      )}
    </main>
  );
}
