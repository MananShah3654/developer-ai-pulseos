'use client';

import { Check, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/components/ui/button';

export function ApprovalActions({ slug, approvalId }: { slug: string; approvalId: string }) {
  const router = useRouter();
  const [pending, setPending] = useState<'APPROVE' | 'REJECT' | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function decide(decision: 'APPROVE' | 'REJECT') {
    setPending(decision);
    setError(null);

    const response = await fetch(`/api/org/${slug}/approvals/${approvalId}/decide`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ decision }),
    });

    const body = (await response.json().catch(() => null)) as {
      error?: { message?: string };
    } | null;

    if (!response.ok) {
      setError(body?.error?.message ?? 'Could not record that decision.');
      setPending(null);
      return;
    }

    router.refresh();
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex gap-2">
        <Button
          type="button"
          size="sm"
          className="rounded-xl bg-emerald-600 text-white hover:bg-emerald-700"
          onClick={() => decide('APPROVE')}
          disabled={pending !== null}
        >
          <Check className="size-4" />
          {pending === 'APPROVE' ? 'Approving…' : 'Approve'}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="destructive"
          className="rounded-xl"
          onClick={() => decide('REJECT')}
          disabled={pending !== null}
        >
          <X className="size-4" />
          {pending === 'REJECT' ? 'Rejecting…' : 'Reject'}
        </Button>
      </div>
      {error !== null && (
        <p role="alert" className="text-destructive text-xs">
          {error}
        </p>
      )}
    </div>
  );
}
