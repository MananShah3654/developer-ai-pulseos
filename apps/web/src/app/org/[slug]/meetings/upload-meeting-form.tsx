'use client';

import { Info, UploadCloud } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/components/ui/button';

interface UploadResponse {
  readonly meeting: {
    readonly id: string;
    readonly status: string;
    readonly errorMessage: string | null;
  };
  readonly approvalCount: number;
  readonly commitmentCount: number;
}

export function UploadMeetingForm({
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

    const response = await fetch(`/api/org/${slug}/meetings`, { method: 'POST', body: formData });
    const body = (await response.json().catch(() => null)) as
      (UploadResponse & { error?: { message?: string } }) | null;

    if (!response.ok) {
      setError(body?.error?.message ?? 'Could not process this recording.');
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
      <div className="flex items-start gap-2 rounded-2xl border border-sky-200/80 bg-sky-50/80 px-4 py-3">
        <Info className="mt-0.5 size-4 shrink-0 text-sky-700" />
        <p className="text-xs leading-5 text-slate-600">
          No real speech-to-text is configured in this environment (§31) — the labelled mock adapter
          reads the uploaded file as a plain-text transcript (one line per utterance, optionally
          &quot;Speaker: text&quot;), whatever its extension. A real MP4/MOV/MP3/WAV won&apos;t
          transcribe meaningfully until a real provider is connected.
        </p>
      </div>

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
            accept=".mp4,.mov,.mp3,.wav,video/mp4,video/quicktime,audio/mpeg,audio/wav"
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
          {result.meeting.status === 'FAILED' ? (
            <p className="text-destructive">
              Processing failed: {result.meeting.errorMessage ?? 'unknown error'}
            </p>
          ) : (
            <p className="text-xs text-slate-500">
              {result.approvalCount} proposal(s) waiting for review, {result.commitmentCount}{' '}
              commitment(s) recorded.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
