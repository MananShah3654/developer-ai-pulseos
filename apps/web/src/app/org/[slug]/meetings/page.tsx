import { listCommitments, listMeetings, listProjects } from '@pulseos/application';

import { getServiceDeps } from '@/server/deps';
import { requireTenantContext } from '@/server/request-context';

import { UploadMeetingForm } from './upload-meeting-form';

export const dynamic = 'force-dynamic';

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
    <main className="flex flex-col gap-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Meetings</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Upload a recording. Extracted requirements, actions, decisions, risks, and bugs show up as
          proposals in{' '}
          <a href={`/org/${slug}/approvals`} className="underline underline-offset-4">
            Approvals
          </a>
          .
        </p>
      </div>

      <UploadMeetingForm
        slug={slug}
        projects={projects.map((project) => ({ id: project.id, name: project.name }))}
      />

      {meetings.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-medium">Uploaded</h2>
          <ul className="divide-y rounded-md border text-sm">
            {meetings.map((meeting) => (
              <li key={meeting.id} className="flex items-center justify-between px-4 py-2">
                <span className="truncate">{meeting.fileName}</span>
                <span className="text-muted-foreground shrink-0 text-xs">
                  {meeting.status.toLowerCase()}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {openCommitments.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-medium">Commitments</h2>
          <ul className="divide-y rounded-md border text-sm">
            {openCommitments.map((commitment) => (
              <li key={commitment.id} className="flex items-center justify-between px-4 py-2">
                <span className="truncate">
                  {commitment.personName !== null && (
                    <span className="font-medium">{commitment.personName}: </span>
                  )}
                  {commitment.text}
                </span>
                <span className="text-muted-foreground shrink-0 text-xs">
                  {commitment.status.toLowerCase()}
                  {commitment.dueAt !== null && ` · due ${commitment.dueAt.toLocaleDateString()}`}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
