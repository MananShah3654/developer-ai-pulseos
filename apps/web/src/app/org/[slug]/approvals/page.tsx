import { listApprovals } from '@pulseos/ai';
import type { Approval } from '@pulseos/domain';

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
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Approvals</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Every write the AI proposes waits here until a human decides (§22, §23).
        </p>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">Pending</h2>

        {pending.length === 0 ? (
          <p className="text-muted-foreground text-sm">Nothing is waiting on you.</p>
        ) : (
          <ul className="divide-y rounded-md border text-sm">
            {pending.map((approval) => (
              <li key={approval.id} className="flex items-center justify-between gap-4 px-4 py-3">
                <div>
                  <p className="font-medium">{approval.actionType}</p>
                  <p className="text-muted-foreground text-xs">{describeApproval(approval)}</p>
                </div>
                <ApprovalActions slug={slug} approvalId={approval.id} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {resolved.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-medium">History</h2>
          <ul className="divide-y rounded-md border text-sm">
            {resolved.map((approval) => (
              <li key={approval.id} className="flex items-center justify-between gap-4 px-4 py-2">
                <div>
                  <p>{approval.actionType}</p>
                  <p className="text-muted-foreground text-xs">{describeApproval(approval)}</p>
                </div>
                <span className="text-muted-foreground shrink-0 text-xs">
                  {approval.status}
                  {approval.executedAt !== null && ' · executed'}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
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
