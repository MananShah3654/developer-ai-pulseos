import { listRequirementsForProject, listWorkItems } from '@pulseos/application';
import { can } from '@pulseos/auth';
import { rankWorkItemsForDeveloper, type WorkItemStatus } from '@pulseos/domain';
import Link from 'next/link';

import { getServiceDeps } from '@/server/deps';
import { requireTenantContext } from '@/server/request-context';

export const dynamic = 'force-dynamic';

const WORK_MEMORY_SIZE = 5;

/**
 * Developer Focus Cockpit (§34, Milestone 4).
 *
 * "Current Focus" and "Ordered Day" come from the explainable priority
 * engine (§41) — the ranking and the reasons are both real. Meeting
 * Evidence, Code Signals, PR/Review State and My AI Teammate are
 * placeholders: they need GitHub data (Milestone 7) and an AI orchestrator
 * (Milestone 5) that do not exist yet.
 */
export default async function FocusCockpitPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { ctx } = await requireTenantContext(slug);
  const deps = getServiceDeps();
  const now = deps.clock.now();

  // listWorkItems authorizes work.read; every caller with access to this
  // page is looking at their own assignments, so there is no cross-user
  // leakage beyond what a shared work.read permission already allows.
  const mine = await listWorkItems(deps, ctx, { assigneeId: ctx.userId });

  const ranked = rankWorkItemsForDeveloper(mine, now);
  const byId = new Map(mine.map((item) => [item.id, item]));

  const [focusRecommendation, ...restRecommendations] = ranked;
  const focusItem =
    focusRecommendation === undefined ? null : (byId.get(focusRecommendation.workItemId) ?? null);

  const workMemory = [...mine]
    .filter((item) => item.id !== focusItem?.id)
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
    .slice(0, WORK_MEMORY_SIZE);

  const requirements =
    focusItem !== null && can(ctx, 'requirement.read')
      ? await listRequirementsForProject(deps, ctx, focusItem.projectId)
      : [];
  const relevantRequirement = [...requirements].sort(
    (a, b) => b.updatedAt.getTime() - a.updatedAt.getTime(),
  )[0];

  if (ranked.length === 0) {
    return (
      <main className="flex flex-col gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Your focus</h1>
        <p className="text-muted-foreground text-sm">
          Nothing is assigned to you yet. Anything you pick up will show here.
        </p>
      </main>
    );
  }

  return (
    <main className="flex flex-col gap-10">
      {focusItem !== null && focusRecommendation !== undefined && (
        <section className="flex flex-col gap-3 rounded-lg border-2 p-6">
          <span className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
            Your #1 focus right now
          </span>
          <Link
            href={`/org/${slug}/work#${focusItem.id}`}
            className="text-xl font-semibold tracking-tight hover:underline"
          >
            {focusItem.title}
          </Link>
          <p className="text-muted-foreground text-sm">
            {focusItem.priority} · {formatStatus(focusItem.status)}
          </p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {focusRecommendation.reasons.map((reason) => (
              <li
                key={reason}
                className="bg-accent text-accent-foreground rounded-full px-3 py-1 text-xs"
              >
                {reason}
              </li>
            ))}
          </ul>
        </section>
      )}

      <Section title="Ordered Day">
        <ol className="divide-y rounded-md border text-sm">
          {restRecommendations.map((rec) => {
            const item = byId.get(rec.workItemId);
            if (item === undefined) return null;

            return (
              <li key={rec.workItemId}>
                <Link
                  href={`/org/${slug}/work#${item.id}`}
                  className="hover:bg-accent flex items-center justify-between gap-4 px-4 py-2"
                >
                  <span className="flex items-center gap-3 truncate">
                    <span className="text-muted-foreground tabular-nums">{rec.rank}</span>
                    <span className="truncate">{item.title}</span>
                  </span>
                  <span className="text-muted-foreground shrink-0 text-xs">
                    {rec.reasons[0] ?? formatStatus(item.status)}
                  </span>
                </Link>
              </li>
            );
          })}
          {restRecommendations.length === 0 && (
            <li className="text-muted-foreground px-4 py-3">
              Nothing else queued — this is everything.
            </li>
          )}
        </ol>
      </Section>

      <Section title="Work Memory">
        {workMemory.length === 0 ? (
          <p className="text-muted-foreground text-sm">No other recent activity yet.</p>
        ) : (
          <ul className="divide-y rounded-md border text-sm">
            {workMemory.map((item) => (
              <li key={item.id}>
                <Link
                  href={`/org/${slug}/work#${item.id}`}
                  className="hover:bg-accent flex items-center justify-between gap-4 px-4 py-2"
                >
                  <span className="truncate">{item.title}</span>
                  <span className="text-muted-foreground shrink-0 text-xs">
                    {formatStatus(item.status)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Relevant Requirement">
        {relevantRequirement === undefined ? (
          <p className="text-muted-foreground text-sm">
            No requirements recorded for this project yet. Work items are not yet linked to specific
            requirements — that traceability arrives with document and meeting intelligence
            (Milestones 8-9).
          </p>
        ) : (
          <div className="rounded-md border px-4 py-3">
            <p className="text-sm font-medium">{relevantRequirement.title}</p>
            <p className="text-muted-foreground mt-1 text-xs">
              Most recently updated requirement in this project — not yet linked to this specific
              work item.
            </p>
          </div>
        )}
      </Section>

      <Placeholder
        title="Meeting Evidence"
        note="Arrives in Milestone 9 (Meeting Intelligence) — recordings that generated this work."
      />
      <Placeholder
        title="Code Signals"
        note="Arrives in Milestone 7 (GitHub) — commits, PR state and CI checks correlated to this work."
      />
      <Placeholder
        title="PR / Review State"
        note="Arrives in Milestone 7 (GitHub) — real pull request and review status."
      />
      <Placeholder
        title="My AI Teammate"
        note="Arrives in Milestone 5 (AI Foundation) — conversational help scoped to your work."
      />
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-medium">{title}</h2>
      {children}
    </section>
  );
}

function Placeholder({ title, note }: { title: string; note: string }) {
  return (
    <section className="flex flex-col gap-2 opacity-70">
      <h2 className="text-lg font-medium">{title}</h2>
      <p className="text-muted-foreground text-sm">{note}</p>
    </section>
  );
}

function formatStatus(status: WorkItemStatus): string {
  return status === 'READY_FOR_QA' ? 'Ready for QA' : status.toLowerCase().replaceAll('_', ' ');
}
