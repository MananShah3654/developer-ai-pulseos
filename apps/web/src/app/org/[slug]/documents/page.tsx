import { listDocuments, listProjects } from '@pulseos/application';
import { FileText } from 'lucide-react';
import Link from 'next/link';

import { getServiceDeps } from '@/server/deps';
import { requireTenantContext } from '@/server/request-context';

import { UploadDocumentForm } from './upload-document-form';

export const dynamic = 'force-dynamic';

const STATUS_TONE: Record<string, string> = {
  ANALYZED: 'bg-emerald-100 text-emerald-700',
  UPLOADED: 'bg-amber-100 text-amber-700',
  PROCESSING: 'bg-amber-100 text-amber-700',
  FAILED: 'bg-rose-100 text-rose-700',
};

function formatStatus(status: string): string {
  return status
    .toLowerCase()
    .split('_')
    .map((part) => part[0]!.toUpperCase() + part.slice(1))
    .join(' ');
}

/**
 * Document upload (§32, Milestone 8). Gated on `meeting.upload` inside the
 * services this page calls — see `document-service.ts`'s doc comment for
 * why that permission, not a separate `document.upload`.
 */
export default async function DocumentsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { ctx } = await requireTenantContext(slug);
  const deps = getServiceDeps();

  const [documents, projects] = await Promise.all([
    listDocuments(deps, ctx),
    listProjects(deps, ctx),
  ]);

  return (
    <main className="flex flex-col gap-6">
      <section className="shell-panel-strong p-8">
        <div className="space-y-4">
          <div className="eyebrow">
            <FileText className="size-4" />
            Document intake
          </div>
          <div className="space-y-3">
            <h1 className="text-4xl font-semibold tracking-tight text-balance text-slate-950">
              Documents
            </h1>
            <p className="max-w-2xl text-base leading-7 text-slate-600">
              Upload a PDF, text file, or image. Extracted requirements, actions, decisions, risks,
              and bugs show up as proposals in{' '}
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
        <h2 className="text-xl font-semibold text-slate-950">Upload a document</h2>
        <div className="mt-5">
          <UploadDocumentForm
            slug={slug}
            projects={projects.map((project) => ({ id: project.id, name: project.name }))}
          />
        </div>
      </section>

      <section className="shell-panel p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xl font-semibold text-slate-950">Uploaded</h2>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
            {documents.length}
          </span>
        </div>

        {documents.length === 0 ? (
          <p className="mt-5 rounded-2xl border border-dashed border-slate-300 bg-slate-50/80 px-4 py-6 text-sm text-slate-600">
            No documents uploaded yet.
          </p>
        ) : (
          <ul className="mt-5 space-y-3">
            {documents.map((document) => (
              <li
                key={document.id}
                className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white/80 px-4 py-4"
              >
                <span className="truncate font-medium text-slate-800">{document.fileName}</span>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
                    STATUS_TONE[document.status] ?? 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {formatStatus(document.status)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
