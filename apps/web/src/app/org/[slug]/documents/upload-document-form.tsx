'use client';

import { CheckCircle2, UploadCloud } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/components/ui/button';

interface UploadResponse {
  readonly document: {
    readonly id: string;
    readonly status: string;
    readonly errorMessage: string | null;
  };
  readonly extraction: { readonly summary: string; readonly itemCount: number } | null;
  readonly approvalCount: number;
}

export function UploadDocumentForm({
  slug,
  projects,
}: {
  slug: string;
  projects: readonly { id: string; name: string }[];
}) {
  const router = useRouter();
  const [projectId, setProjectId] = useState(projects[0]?.id ?? '');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<UploadResponse | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setResult(null);

    const form = event.currentTarget;
    const fileInput = form.elements.namedItem('file') as HTMLInputElement | null;
    const file = fileInput?.files?.[0];

    if (file === undefined) {
      setError('Choose a file first.');
      setPending(false);
      return;
    }

    const formData = new FormData();
    formData.set('file', file);
    if (projectId.length > 0) formData.set('projectId', projectId);

    const response = await fetch(`/api/org/${slug}/documents`, { method: 'POST', body: formData });
    const body = (await response.json().catch(() => null)) as
      (UploadResponse & { error?: { message?: string } }) | null;

    if (!response.ok) {
      setError(body?.error?.message ?? 'Could not process this document.');
      setPending(false);
      return;
    }

    setResult(body);
    form.reset();
    setPending(false);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={handleSubmit} className="flex flex-wrap items-end gap-3">
        {projects.length > 0 && (
          <label className="flex flex-col gap-2 text-sm font-medium text-slate-700">
            Project
            <select
              value={projectId}
              onChange={(event) => setProjectId(event.target.value)}
              className="border-input h-11 min-w-[10rem] rounded-xl border bg-white px-3 text-sm outline-none transition focus:border-sky-300 focus:ring-4 focus:ring-sky-100"
            >
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </select>
          </label>
        )}

        <label className="flex flex-col gap-2 text-sm font-medium text-slate-700">
          File
          <input
            type="file"
            name="file"
            required
            accept=".pdf,.txt,.png,.jpg,.jpeg,application/pdf,text/plain,image/png,image/jpeg"
            className="border-input h-11 rounded-xl border bg-white px-3 text-sm outline-none transition file:mr-3 file:h-full file:cursor-pointer file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:text-sm file:font-medium file:text-slate-700 focus:border-sky-300 focus:ring-4 focus:ring-sky-100"
          />
        </label>

        <Button type="submit" disabled={pending} className="h-11 rounded-xl">
          <UploadCloud className="size-4" />
          {pending ? 'Processing…' : 'Upload'}
        </Button>
      </form>

      {error !== null && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}

      {result !== null && (
        <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-4 text-sm">
          {result.document.status === 'FAILED' ? (
            <p className="text-destructive">
              Processing failed: {result.document.errorMessage ?? 'unknown error'}
            </p>
          ) : (
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
              <div>
                <p className="text-slate-800">
                  {result.extraction?.summary ?? 'No summary produced.'}
                </p>
                <p className="mt-2 text-xs text-slate-500">
                  {result.extraction?.itemCount ?? 0} item(s) extracted, {result.approvalCount}{' '}
                  proposal(s) waiting for review.
                </p>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
