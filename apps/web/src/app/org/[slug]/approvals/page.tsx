import { listApprovals } from '@pulseos/ai';
import type { Approval } from '@pulseos/domain';
import { CheckCircle2, ClipboardCheck, History, ShieldCheck, XCircle } from 'lucide-react';

import { getServiceDeps } from '@/server/deps';
import { requireTenantContext } from '@/server/request-context';

import { ApprovalActions } from './approval-actions';

export const dynamic = 'force-dynamic';

/** The Approval Model's UI (§23, Milestone 6) — gated on `approval.review` inside `listApprovals`. */
export default async function ApprovalsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { ctx } = await requireTenantContext(slug);
  const deps = getServiceDeps();

  const approvals = await listApprovals(deps, ctx);
  const pending = approvals.filter((approval) => approval.status === 'PENDING');
  const resolved = approvals.filter((approval) => approval.status !== 'PENDING');

  return (
    <main className="flex flex-col gap-8">
      <section className="shell-panel-strong space-y-4 p-8">
        <div className="eyebrow">
          <ShieldCheck className="size-4" />
          Human review gate
        </div>
        <div className="space-y-3">
          <h1 className="text-4xl font-semibold tracking-tight text-balance text-slate-950">
            Approvals
          </h1>
          <p className="max-w-2xl text-base leading-7 text-slate-600">
            Every write the AI proposes waits here until a human decides (§22, §23).
          </p>
        </div>
      </section>

      <section className="shell-panel p-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="size-5 text-sky-700" />
            <h2 className="text-xl font-semibold text-slate-950">Pending</h2>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
            {pending.length} waiting
          </span>
        </div>

        {pending.length === 0 ? (
          <p className="mt-5 rounded-2xl border border-dashed border-slate-300 bg-slate-50/80 px-4 py-6 text-sm text-slate-600">
            Nothing is waiting on you.
          </p>
        ) : (
          <ul className="mt-5 space-y-3">
            {pending.map((approval) => (
              <li
                key={approval.id}
                className="rounded-2xl border border-slate-200/80 bg-white/80 p-4"
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Action
                      </p>
                      <p className="mt-1 text-sm font-semibold text-slate-900">
                        {approval.actionType}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Details
                      </p>
                      <p className="mt-1 text-sm text-slate-700">{describeApproval(approval)}</p>
                    </div>
                  </div>
                  <div className="shrink-0">
                    <ApprovalActions slug={slug} approvalId={approval.id} />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {resolved.length > 0 && (
        <section className="shell-panel p-6">
          <div className="flex items-center gap-2">
            <History className="size-5 text-slate-500" />
            <h2 className="text-xl font-semibold text-slate-950">History</h2>
          </div>

          <ul className="mt-5 space-y-3">
            {resolved.map((approval) => (
              <li
                key={approval.id}
                className="rounded-2xl border border-slate-200/80 bg-white/60 p-4"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 space-y-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Action
                      </p>
                      <p className="mt-1 text-sm font-semibold text-slate-900">
                        {approval.actionType}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Details
                      </p>
                      <p className="mt-1 text-sm text-slate-700">{describeApproval(approval)}</p>
                    </div>
                  </div>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${statusTone(approval.status)}`}
                  >
                    {approval.status === 'APPROVED' ? (
                      <CheckCircle2 className="size-3.5" />
                    ) : approval.status === 'REJECTED' ? (
                      <XCircle className="size-3.5" />
                    ) : null}
                    {approval.status}
                    {approval.executedAt !== null && ' · executed'}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}

function statusTone(status: Approval['status']): string {
  if (status === 'APPROVED') return 'bg-emerald-50 text-emerald-700';
  if (status === 'REJECTED') return 'bg-rose-50 text-rose-700';

  return 'bg-slate-100 text-slate-600';
}

function describeApproval(approval: Approval): string {
  const payload = approval.payload;

  if (payload === null || typeof payload !== 'object') return approval.targetType;

  const record = payload as Record<string, unknown>;

  if (typeof record['summary'] === 'string') return record['summary'];
  if (typeof record['key'] === 'string') return `Issue ${record['key']}`;

  if (typeof record['title'] === 'string') {
    const pageNumber = record['pageNumber'];
    if (typeof pageNumber === 'number') return `${record['title']} (page ${pageNumber})`;

    const timestampStartSeconds = record['timestampStartSeconds'];
    if (typeof timestampStartSeconds === 'number') {
      return `${record['title']} (at ${timestampStartSeconds}s)`;
    }

    return record['title'];
  }

  return approval.targetType;
}
