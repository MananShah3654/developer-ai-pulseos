import { listCommitments, listMeetings, listProjects } from '@pulseos/application';
import { CalendarClock } from 'lucide-react';
import Link from 'next/link';

import { getServiceDeps } from '@/server/deps';
import { requireTenantContext } from '@/server/request-context';

import { UploadMeetingForm } from './upload-meeting-form';

export const dynamic = 'force-dynamic';

const MEETING_STATUS_TONE: Record<string, string> = {
  ANALYZED: 'bg-emerald-100 text-emerald-700',
  UPLOADED: 'bg-amber-100 text-amber-700',
  TRANSCRIBING: 'bg-amber-100 text-amber-700',
  FAILED: 'bg-rose-100 text-rose-700',
};

const COMMITMENT_STATUS_TONE: Record<string, string> = {
  OPEN: 'bg-sky-100 text-sky-700',
  AT_RISK: 'bg-amber-100 text-amber-700',
  OVERDUE: 'bg-rose-100 text-rose-700',
};

function formatStatus(status: string): string {
  return status
    .toLowerCase()
    .split('_')
    .map((part) => part[0]!.toUpperCase() + part.slice(1))
    .join(' ');
}

/** Meeting upload (§31, Milestone 9). Gated on `meeting.upload`/`meeting.read` inside the services this page calls. */
export default async function MeetingsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { ctx } = await requireTenantContext(slug);
  const deps = getServiceDeps();

  const [meetings, projects, commitments] = await Promise.all([
    listMeetings(deps, ctx),
    listProjects(deps, ctx),
    listCommitments(deps, ctx),
  ]);

  const openCommitments = commitments.filter(
    (commitment) => commitment.status !== 'FULFILLED' && commitment.status !== 'CANCELLED',
  );

  return (
    <main className="flex flex-col gap-6">
      <section className="shell-panel-strong p-8">
        <div className="space-y-4">
          <div className="eyebrow">
            <CalendarClock className="size-4" />
            Meeting intake
          </div>
          <div className="space-y-3">
            <h1 className="text-4xl font-semibold tracking-tight text-balance text-slate-950">
              Meetings
            </h1>
            <p className="max-w-2xl text-base leading-7 text-slate-600">
              Upload a recording. Extracted requirements, actions, decisions, risks, and bugs show
              up as proposals in{' '}
              <Link
                href={`/org/${slug}/approvals`}
                className="font-medium text-sky-700 underline underline-offset-4 hover:text-sky-900"
              >
                Approvals
              </Link>
              .
            </p>
          </div>
        </div>
      </section>

      <section className="shell-panel p-6">
        <h2 className="text-xl font-semibold text-slate-950">Upload a recording</h2>
        <div className="mt-5">
          <UploadMeetingForm
            slug={slug}
            projects={projects.map((project) => ({ id: project.id, name: project.name }))}
          />
        </div>
      </section>

      <section className="shell-panel p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xl font-semibold text-slate-950">Uploaded</h2>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
            {meetings.length}
          </span>
        </div>

        {meetings.length === 0 ? (
          <p className="mt-5 rounded-2xl border border-dashed border-slate-300 bg-slate-50/80 px-4 py-6 text-sm text-slate-600">
            No meetings uploaded yet.
          </p>
        ) : (
          <ul className="mt-5 space-y-3">
            {meetings.map((meeting) => (
              <li
                key={meeting.id}
                className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white/80 px-4 py-4"
              >
                <span className="truncate font-medium text-slate-800">{meeting.fileName}</span>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
                    MEETING_STATUS_TONE[meeting.status] ?? 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {formatStatus(meeting.status)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {openCommitments.length > 0 && (
        <section className="shell-panel p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-xl font-semibold text-slate-950">Commitments</h2>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
              {openCommitments.length}
            </span>
          </div>

          <ul className="mt-5 space-y-3">
            {openCommitments.map((commitment) => (
              <li
                key={commitment.id}
                className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white/80 px-4 py-4"
              >
                <span className="min-w-0 truncate text-sm text-slate-700">
                  {commitment.personName !== null && (
                    <span className="font-semibold text-slate-900">{commitment.personName}: </span>
                  )}
                  {commitment.text}
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  {commitment.dueAt !== null && (
                    <span className="text-xs text-slate-500">
                      due {commitment.dueAt.toLocaleDateString()}
                    </span>
                  )}
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                      COMMITMENT_STATUS_TONE[commitment.status] ?? 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {formatStatus(commitment.status)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
