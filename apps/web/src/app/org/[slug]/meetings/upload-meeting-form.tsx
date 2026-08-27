'use client';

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
      <p className="text-muted-foreground text-xs">
        No real speech-to-text is configured in this environment (§31) — the labelled mock adapter
        reads the uploaded file as a plain-text transcript (one line per utterance, optionally
        &quot;Speaker: text&quot;), whatever its extension. A real MP4/MOV/MP3/WAV won&apos;t
        transcribe meaningfully until a real provider is connected.
      </p>

      <form onSubmit={handleSubmit} className="flex flex-wrap items-center gap-2">
        {projects.length > 0 && (
          <select
            value={projectId}
            onChange={(event) => setProjectId(event.target.value)}
            className="border-input h-9 rounded-md border px-3 text-sm"
          >
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
        )}

        <input
          type="file"
          name="file"
          required
          accept=".mp4,.mov,.mp3,.wav,video/mp4,video/quicktime,audio/mpeg,audio/wav"
          className="text-sm"
        />

        <Button type="submit" disabled={pending}>
          {pending ? 'Processing…' : 'Upload'}
        </Button>
      </form>

      {error !== null && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}

      {result !== null && (
        <div className="rounded-md border p-4 text-sm">
          {result.meeting.status === 'FAILED' ? (
            <p className="text-destructive">
              Processing failed: {result.meeting.errorMessage ?? 'unknown error'}
            </p>
          ) : (
            <p className="text-muted-foreground text-xs">
              {result.approvalCount} proposal(s) waiting for review, {result.commitmentCount}{' '}
              commitment(s) recorded.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
