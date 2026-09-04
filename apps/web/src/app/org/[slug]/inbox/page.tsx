import { listApprovals } from '@pulseos/ai';
import { listEscalations, listWorkItems } from '@pulseos/application';
import { can } from '@pulseos/auth';

import { buildUniversalInbox } from '@/lib/inbox';
import { getServiceDeps } from '@/server/deps';
import { requireTenantContext } from '@/server/request-context';

import { InboxList } from './inbox-list';

export const dynamic = 'force-dynamic';

/**
 * The Universal Work Inbox (§80, Milestone 19) — see `lib/inbox.ts` for
 * why this unifies WorkItems/Approvals/Escalations rather than
 * re-fetching and re-deduplicating every upstream source a second time.
 */
export default async function InboxPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { ctx } = await requireTenantContext(slug);
  const deps = getServiceDeps();

  const [myWorkItems, approvals, escalations] = await Promise.all([
    listWorkItems(deps, ctx, { assigneeId: ctx.userId, statuses: ['BLOCKED', 'FAILED', 'READY_FOR_QA', 'TESTING'] }),
    can(ctx, 'approval.review') ? listApprovals(deps, ctx) : Promise.resolve([]),
    can(ctx, 'goal.read') ? listEscalations(deps, ctx, 'OPEN') : Promise.resolve([]),
  ]);

  const items = buildUniversalInbox(slug, {
    workItems: myWorkItems.map((item) => ({
      id: item.id,
      title: item.title,
      status: item.status as 'BLOCKED' | 'FAILED' | 'READY_FOR_QA' | 'TESTING',
      priority: item.priority,
      updatedAt: item.updatedAt.toISOString(),
    })),
    approvals: approvals
      .filter((approval) => approval.status === 'PENDING')
      .map((approval) => ({
        id: approval.id,
        actionType: approval.actionType,
        requestedAt: approval.requestedAt.toISOString(),
      })),
    escalations: escalations.map((escalation) => ({
      id: escalation.id,
      reason: escalation.reason,
      createdAt: escalation.createdAt.toISOString(),
      goalId: escalation.goalId,
    })),
  });

  return (
    <main className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Inbox</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Everything that actually needs your decision — assigned work stuck on you, approvals
          waiting on you, and AI employees asking for help — in one outcome-oriented list (§80).
        </p>
      </div>

      <InboxList items={items} />
    </main>
  );
}
