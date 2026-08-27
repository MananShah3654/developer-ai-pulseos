import { listDocuments, listProjects } from '@pulseos/application';

import { getServiceDeps } from '@/server/deps';
import { requireTenantContext } from '@/server/request-context';

import { UploadDocumentForm } from './upload-document-form';

export const dynamic = 'force-dynamic';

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
    <main className="flex flex-col gap-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Documents</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Upload a PDF, text file, or image. Extracted requirements, actions, decisions, risks, and
          bugs show up as proposals in{' '}
          <a href={`/org/${slug}/approvals`} className="underline underline-offset-4">
            Approvals
          </a>
          .
        </p>
      </div>

      <UploadDocumentForm
        slug={slug}
        projects={projects.map((project) => ({ id: project.id, name: project.name }))}
      />

      {documents.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-medium">Uploaded</h2>
          <ul className="divide-y rounded-md border text-sm">
            {documents.map((document) => (
              <li key={document.id} className="flex items-center justify-between px-4 py-2">
                <span className="truncate">{document.fileName}</span>
                <span className="text-muted-foreground shrink-0 text-xs">
                  {document.status.toLowerCase()}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
