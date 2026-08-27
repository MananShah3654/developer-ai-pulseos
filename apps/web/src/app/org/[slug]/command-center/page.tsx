import { explainDeliverySignals, listApprovals } from '@pulseos/ai';
import {
  listCommitments,
  listMembers,
  listProjects,
  listPullRequestSnapshots,
  listWorkItems,
} from '@pulseos/application';
import { can } from '@pulseos/auth';
import {
  assessCommitmentRisk,
  type AttentionCategory,
  type AttentionItem,
  buildAttentionInbox,
  computeDeliverySignals,
  computeTeamWorkload,
  isTerminal,
  type Project,
  type ProjectRiskSummary,
  type RiskLevel,
  summarizeProjectRisk,
  type TeamWorkloadEntry,
} from '@pulseos/domain';
import Link from 'next/link';

import { getServiceDeps } from '@/server/deps';
import { requireTenantContext } from '@/server/request-context';

export const dynamic = 'force-dynamic';

/**
 * Owner / Manager Command Center (§33, Milestone 3).
 *
 * Every number and every reason on this page is computed deterministically
 * from Milestone 2 data (§40) — no AI yet. "AI Decision Queue" surfaces
 * pending `Approval`s from Milestone 6's write path — real, human-reviewed
 * decisions, not a placeholder.
 */
export default async function CommandCenterPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { ctx, organization } = await requireTenantContext(slug);

  // Gate matches the same permission `org/[slug]/page.tsx` uses to decide
  // between the oversight and focus views — Command Center is the oversight
  // page, so it requires the same permission that unlocks that view.
  if (!can(ctx, 'work.change_priority')) {
    return (
      <main className="flex flex-col gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Not available</h1>
        <p className="text-muted-foreground text-sm">
          The Command Center is for roles with organization-wide oversight. Your{' '}
          <Link href={`/org/${slug}`} className="underline underline-offset-4">
            work
          </Link>{' '}
          is still here.
        </p>
      </main>
    );
  }

  const deps = getServiceDeps();
  const now = deps.clock.now();

  const [items, projects, members, approvals, commitments, pullRequests] = await Promise.all([
    listWorkItems(deps, ctx),
    listProjects(deps, ctx),
    can(ctx, 'members.read') ? listMembers(deps, ctx) : Promise.resolve([]),
    // Every role that reaches this page (work.change_priority) also holds
    // approval.review/meeting.read/github.read in today's matrix — see
    // role-permissions.ts.
    listApprovals(deps, ctx, 'PENDING'),
    listCommitments(deps, ctx),
    listPullRequestSnapshots(deps, ctx),
  ]);

  const open = items.filter((item) => !isTerminal(item.status));
  const blocked = open.filter((item) => item.status === 'BLOCKED');
  const critical = open.filter((item) => item.priority === 'CRITICAL');

  const projectRisks = projects.map((project) => summarizeProjectRisk(project.id, items, now));
  const escalations = projectRisks.filter((risk) => risk.level === 'ESCALATE').length;
  const atRiskProjects = projectRisks.filter((risk) => risk.level === 'AT_RISK').length;

  const workload = computeTeamWorkload(items, now);
  const roleByUserId = new Map(members.map((member) => [member.userId, member.role]));

  const attention = buildAttentionInbox(items, now);
  const needsAction = attention.filter((entry) => entry.category === 'NEEDS_ACTION');

  // Milestone 10: delivery signals wired for real, from GitHub PR data (§7)
  // and commitment due dates (§9), not seed placeholders.
  const pullRequestsById = new Map(pullRequests.map((pr) => [pr.id, pr]));
  const deliverySignals = open.flatMap((item) =>
    computeDeliverySignals(item, pullRequestsById, now),
  );

  const workItemsById = new Map(items.map((item) => [item.id, item]));
  const openCommitments = commitments.filter(
    (commitment) => commitment.status !== 'FULFILLED' && commitment.status !== 'CANCELLED',
  );
  const commitmentRisks = openCommitments
    .map((commitment) =>
      assessCommitmentRisk(
        commitment,
        commitment.linkedWorkItemIds
          .map((id) => workItemsById.get(id))
          .filter((wi) => wi !== undefined),
        now,
      ),
    )
    .filter((risk) => risk.reason !== null);

  const riskExplanation =
    deliverySignals.length + commitmentRisks.length > 0
      ? await explainDeliverySignals(deps.provider, [
          ...deliverySignals.map((signal) => signal.reason),
          ...commitmentRisks
            .map((risk) => risk.reason)
            .filter((reason): reason is string => reason !== null),
        ])
      : null;

  return (
    <main className="flex flex-col gap-10">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{organization.name}</h1>
        <p className="mt-1 text-lg">
          {needsAction.length === 0
            ? 'Nothing needs a decision right now.'
            : `${needsAction.length} decision${needsAction.length === 1 ? '' : 's'} need${
                needsAction.length === 1 ? 's' : ''
              } you.`}
        </p>
        <p className="text-muted-foreground mt-1 text-sm">Everything else is moving.</p>
      </div>

      <Section title="AI Decision Queue">
        {approvals.length === 0 ? (
          <p className="text-muted-foreground text-sm">Nothing is waiting on a decision.</p>
        ) : (
          <>
            <p className="text-muted-foreground mb-3 text-sm">
              {approvals.length} proposed action{approvals.length === 1 ? '' : 's'} awaiting your
              review.
            </p>
            <Link href={`/org/${slug}/approvals`} className="text-sm underline underline-offset-4">
              Review in Approvals →
            </Link>
          </>
        )}
      </Section>

      <Section title="Execution Health">
        <div className="grid gap-3 sm:grid-cols-4">
          <Stat label="Open items" value={open.length} tone="muted" />
          <Stat label="Critical open" value={critical.length} tone="destructive" />
          <Stat label="Blocked" value={blocked.length} tone="destructive" />
          <Stat label="Escalations" value={escalations} tone="destructive" />
        </div>
      </Section>

      <Section title="Project Risk">
        {projects.length === 0 ? (
          <p className="text-muted-foreground text-sm">No projects yet.</p>
        ) : (
          <>
            {atRiskProjects + escalations > 0 && (
              <p className="text-muted-foreground mb-3 text-sm">
                {escalations} project{escalations === 1 ? '' : 's'} need escalation,{' '}
                {atRiskProjects} at risk.
              </p>
            )}
            <ul className="divide-y rounded-md border text-sm">
              {projects.map((project) => (
                <ProjectRiskRow
                  key={project.id}
                  slug={slug}
                  project={project}
                  risk={
                    projectRisks.find((risk) => risk.projectId === project.id) ?? {
                      projectId: project.id,
                      level: 'ON_TRACK',
                      atRiskCount: 0,
                      escalateCount: 0,
                      topReasons: [],
                    }
                  }
                />
              ))}
            </ul>
          </>
        )}
      </Section>

      <Section title="Team Pulse">
        {workload.length === 0 ? (
          <p className="text-muted-foreground text-sm">No active assignments yet.</p>
        ) : (
          <ul className="divide-y rounded-md border text-sm">
            {workload.map((entry) => (
              <TeamPulseRow
                key={entry.userId}
                entry={entry}
                role={roleByUserId.get(entry.userId)}
              />
            ))}
          </ul>
        )}
      </Section>

      <Section title="Attention Inbox">
        <AttentionInbox entries={attention} slug={slug} />
      </Section>

      <Section title="Delivery Signals">
        {deliverySignals.length === 0 && commitmentRisks.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            No GitHub or commitment signals are flagged right now.
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            {riskExplanation !== null && (
              <p className="text-sm whitespace-pre-wrap">{riskExplanation}</p>
            )}
            {deliverySignals.length > 0 && (
              <ul className="divide-y rounded-md border text-sm">
                {deliverySignals.map((signal, index) => (
                  <li
                    key={`${signal.workItemId}-${index}`}
                    className="flex items-center justify-between gap-4 px-4 py-2"
                  >
                    <Link
                      href={`/org/${slug}/work#${signal.workItemId}`}
                      className="hover:underline"
                    >
                      {workItemsById.get(signal.workItemId)?.title ?? signal.workItemId}
                    </Link>
                    <span className="text-muted-foreground shrink-0 text-xs">
                      {signal.signal.replaceAll('_', ' ')}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {commitmentRisks.length > 0 && (
              <ul className="divide-y rounded-md border text-sm">
                {commitmentRisks.map((risk) => {
                  const commitment = commitments.find((c) => c.id === risk.commitmentId);
                  return (
                    <li
                      key={risk.commitmentId}
                      className="flex items-center justify-between gap-4 px-4 py-2"
                    >
                      <span className="truncate">{commitment?.text ?? risk.commitmentId}</span>
                      <span className="text-muted-foreground shrink-0 text-xs">
                        {risk.status.toLowerCase()}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </Section>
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

function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: 'destructive' | 'muted';
}) {
  return (
    <div className="rounded-md border px-4 py-3">
      <div className="text-muted-foreground text-xs">{label}</div>
      <div
        className={`mt-1 text-2xl font-semibold tabular-nums ${
          tone === 'destructive' && value > 0 ? 'text-destructive' : ''
        }`}
      >
        {value}
      </div>
    </div>
  );
}

function ProjectRiskRow({
  slug,
  project,
  risk,
}: {
  slug: string;
  project: Project;
  risk: ProjectRiskSummary;
}) {
  return (
    <li className="flex flex-col gap-1 px-4 py-3">
      <div className="flex items-center justify-between gap-4">
        <Link href={`/org/${slug}/projects`} className="hover:underline">
          {project.name}
        </Link>
        <RiskBadge level={risk.level} />
      </div>
      {risk.topReasons.length > 0 && (
        <p className="text-muted-foreground text-xs">{risk.topReasons.join(' · ')}</p>
      )}
    </li>
  );
}

function RiskBadge({ level }: { level: RiskLevel }) {
  const label = level === 'ESCALATE' ? 'Escalate' : level === 'AT_RISK' ? 'At risk' : 'On track';
  const tone =
    level === 'ESCALATE'
      ? 'text-destructive'
      : level === 'AT_RISK'
        ? 'text-amber-600 dark:text-amber-500'
        : 'text-muted-foreground';

  return <span className={`shrink-0 text-xs font-medium ${tone}`}>{label}</span>;
}

function TeamPulseRow({ entry, role }: { entry: TeamWorkloadEntry; role: string | undefined }) {
  return (
    <li className="flex items-center justify-between gap-4 px-4 py-2">
      <span className="truncate">
        {entry.userId}
        {role !== undefined && <span className="text-muted-foreground"> · {role}</span>}
      </span>
      <span className="text-muted-foreground shrink-0 text-xs">
        {entry.activeItems} active
        {entry.blockedItems > 0 && ` · ${entry.blockedItems} blocked`}
        {entry.overdueItems > 0 && ` · ${entry.overdueItems} overdue`}
        {entry.overloaded && <span className="text-destructive"> · overloaded</span>}
      </span>
    </li>
  );
}

function AttentionInbox({ entries, slug }: { entries: readonly AttentionItem[]; slug: string }) {
  if (entries.length === 0) {
    return <p className="text-muted-foreground text-sm">Nothing waiting for a look.</p>;
  }

  return (
    <div className="flex flex-col gap-4">
      {(['NEEDS_ACTION', 'WAITING', 'FYI'] as const satisfies readonly AttentionCategory[]).map(
        (category) => {
          const inCategory = entries.filter((entry) => entry.category === category);
          if (inCategory.length === 0) return null;

          return (
            <div key={category} className="flex flex-col gap-2">
              <h3 className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
                {attentionCategoryLabel(category)}
              </h3>
              <ul className="divide-y rounded-md border text-sm">
                {inCategory.map((entry) => (
                  <li key={entry.workItemId}>
                    <Link
                      href={`/org/${slug}/work#${entry.workItemId}`}
                      className="hover:bg-accent flex items-center justify-between gap-4 px-4 py-2"
                    >
                      <span className="truncate">{entry.headline}</span>
                      <span className="text-muted-foreground shrink-0 text-xs">{entry.detail}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          );
        },
      )}
    </div>
  );
}

function attentionCategoryLabel(category: AttentionCategory): string {
  switch (category) {
    case 'NEEDS_ACTION':
      return 'Needs action';
    case 'WAITING':
      return 'Waiting';
    case 'FYI':
      return 'FYI';
  }
}
