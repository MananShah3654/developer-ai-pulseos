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
import {
  AlertTriangle,
  BrainCircuit,
  Gauge,
  GitPullRequest,
  Inbox,
  ShieldAlert,
  Sparkles,
  Users,
} from 'lucide-react';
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
      <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center gap-4 px-6">
        <div className="shell-panel p-8">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-950">Not available</h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            The Command Center is for roles with organization-wide oversight. Your{' '}
            <Link href={`/org/${slug}`} className="font-medium text-sky-700 hover:text-sky-900">
              work
            </Link>{' '}
            is still here.
          </p>
        </div>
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

  const decisionSummary =
    needsAction.length === 0
      ? 'Nothing needs a decision right now.'
      : `${needsAction.length} decision${needsAction.length === 1 ? '' : 's'} need${
          needsAction.length === 1 ? 's' : ''
        } you.`;

  return (
    <main className="flex flex-col gap-6">
      <section className="shell-panel-strong p-8">
        <div className="eyebrow">
          <Gauge className="size-4" />
          Command Center
        </div>
        <div className="mt-4 space-y-3">
          <h1 className="text-4xl font-semibold tracking-tight text-balance text-slate-950">
            {organization.name}
          </h1>
          <p className="max-w-2xl text-base leading-7 text-slate-600">
            Every number and every reason on this page is computed deterministically from live
            work-item, project, and approval data — no placeholders. {decisionSummary}
          </p>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-4">
          <MetricCard icon={Inbox} label="Open items" value={open.length} tone="neutral" />
          <MetricCard icon={AlertTriangle} label="Critical open" value={critical.length} tone="critical" />
          <MetricCard icon={ShieldAlert} label="Blocked" value={blocked.length} tone="critical" />
          <MetricCard icon={Gauge} label="Escalations" value={escalations} tone="critical" />
        </div>
      </section>

      <section className="shell-panel p-6">
        <div className="flex items-center gap-2">
          <BrainCircuit className="size-5 text-sky-700" />
          <h2 className="text-xl font-semibold text-slate-950">AI Decision Queue</h2>
        </div>

        {approvals.length === 0 ? (
          <p className="mt-5 rounded-2xl border border-dashed border-slate-300 bg-slate-50/80 px-4 py-6 text-sm text-slate-600">
            Nothing is waiting on a decision.
          </p>
        ) : (
          <div className="mt-5 flex flex-col gap-3">
            <p className="text-sm text-slate-600">
              {approvals.length} proposed action{approvals.length === 1 ? '' : 's'} awaiting your
              review.
            </p>
            <Link
              href={`/org/${slug}/approvals`}
              className="inline-flex w-fit items-center gap-2 rounded-full bg-slate-950 px-4 py-2 text-sm font-medium text-white"
            >
              <Sparkles className="size-4" />
              Review in Approvals
            </Link>
          </div>
        )}
      </section>

      <section className="shell-panel p-6">
        <div className="flex items-center gap-2">
          <ShieldAlert className="size-5 text-sky-700" />
          <h2 className="text-xl font-semibold text-slate-950">Project Risk</h2>
        </div>

        {projects.length === 0 ? (
          <p className="mt-5 rounded-2xl border border-dashed border-slate-300 bg-slate-50/80 px-4 py-6 text-sm text-slate-600">
            No projects yet.
          </p>
        ) : (
          <>
            {atRiskProjects + escalations > 0 && (
              <p className="mt-4 text-sm text-slate-600">
                {escalations} project{escalations === 1 ? '' : 's'} need escalation,{' '}
                {atRiskProjects} at risk.
              </p>
            )}
            <ul className="mt-5 flex flex-col gap-3">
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
      </section>

      <section className="shell-panel p-6">
        <div className="flex items-center gap-2">
          <Users className="size-5 text-sky-700" />
          <h2 className="text-xl font-semibold text-slate-950">Team Pulse</h2>
        </div>

        {workload.length === 0 ? (
          <p className="mt-5 rounded-2xl border border-dashed border-slate-300 bg-slate-50/80 px-4 py-6 text-sm text-slate-600">
            No active assignments yet.
          </p>
        ) : (
          <ul className="mt-5 flex flex-col gap-3">
            {workload.map((entry) => (
              <TeamPulseRow key={entry.userId} entry={entry} role={roleByUserId.get(entry.userId)} />
            ))}
          </ul>
        )}
      </section>

      <section className="shell-panel p-6">
        <div className="flex items-center gap-2">
          <Inbox className="size-5 text-sky-700" />
          <h2 className="text-xl font-semibold text-slate-950">Attention Inbox</h2>
        </div>

        <div className="mt-5">
          <AttentionInbox entries={attention} slug={slug} />
        </div>
      </section>

      <section className="shell-panel p-6">
        <div className="flex items-center gap-2">
          <GitPullRequest className="size-5 text-sky-700" />
          <h2 className="text-xl font-semibold text-slate-950">Delivery Signals</h2>
        </div>

        {deliverySignals.length === 0 && commitmentRisks.length === 0 ? (
          <p className="mt-5 rounded-2xl border border-dashed border-slate-300 bg-slate-50/80 px-4 py-6 text-sm text-slate-600">
            No GitHub or commitment signals are flagged right now.
          </p>
        ) : (
          <div className="mt-5 flex flex-col gap-4">
            {riskExplanation !== null && (
              <p className="rounded-2xl border border-sky-200/80 bg-sky-50/80 px-4 py-3 text-sm leading-6 whitespace-pre-wrap text-slate-700">
                {riskExplanation}
              </p>
            )}
            {deliverySignals.length > 0 && (
              <ul className="flex flex-col gap-3">
                {deliverySignals.map((signal, index) => (
                  <li key={`${signal.workItemId}-${index}`}>
                    <Link
                      href={`/org/${slug}/work#${signal.workItemId}`}
                      className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white/80 px-4 py-4 transition hover:-translate-y-0.5 hover:border-sky-200 hover:shadow-lg"
                    >
                      <span className="truncate font-medium text-slate-800">
                        {workItemsById.get(signal.workItemId)?.title ?? signal.workItemId}
                      </span>
                      <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                        {signal.signal.replaceAll('_', ' ')}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {commitmentRisks.length > 0 && (
              <ul className="flex flex-col gap-3">
                {commitmentRisks.map((risk) => {
                  const commitment = commitments.find((c) => c.id === risk.commitmentId);
                  return (
                    <li
                      key={risk.commitmentId}
                      className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white/80 px-4 py-4"
                    >
                      <span className="truncate font-medium text-slate-800">
                        {commitment?.text ?? risk.commitmentId}
                      </span>
                      <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-700">
                        {risk.status.toLowerCase()}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </section>
    </main>
  );
}

function MetricCard({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: number;
  tone: 'neutral' | 'critical';
}) {
  const highlighted = tone === 'critical' && value > 0;

  return (
    <div className="rounded-[1.4rem] border border-white/70 bg-white/80 p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <span
          className={`rounded-2xl p-3 ${
            highlighted ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-700'
          }`}
        >
          <Icon className="size-4" />
        </span>
        <span
          className={`text-3xl font-semibold tabular-nums ${
            highlighted ? 'text-rose-700' : 'text-slate-950'
          }`}
        >
          {value}
        </span>
      </div>
      <p className="mt-4 text-sm font-medium text-slate-600">{label}</p>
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
    <li>
      <Link
        href={`/org/${slug}/projects`}
        className="flex flex-col gap-1 rounded-2xl border border-slate-200/80 bg-white/80 px-4 py-4 transition hover:-translate-y-0.5 hover:border-sky-200 hover:shadow-lg"
      >
        <div className="flex items-center justify-between gap-4">
          <span className="font-medium text-slate-800">{project.name}</span>
          <RiskBadge level={risk.level} />
        </div>
        {risk.topReasons.length > 0 && (
          <p className="text-xs text-slate-500">{risk.topReasons.join(' · ')}</p>
        )}
      </Link>
    </li>
  );
}

function RiskBadge({ level }: { level: RiskLevel }) {
  const label = level === 'ESCALATE' ? 'Escalate' : level === 'AT_RISK' ? 'At risk' : 'On track';
  const tone =
    level === 'ESCALATE'
      ? 'bg-rose-100 text-rose-700'
      : level === 'AT_RISK'
        ? 'bg-amber-100 text-amber-700'
        : 'bg-emerald-100 text-emerald-700';

  return (
    <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${tone}`}>{label}</span>
  );
}

function TeamPulseRow({ entry, role }: { entry: TeamWorkloadEntry; role: string | undefined }) {
  return (
    <li className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white/80 px-4 py-4">
      <span className="truncate font-medium text-slate-800">
        {entry.userId}
        {role !== undefined && <span className="text-slate-500"> · {role}</span>}
      </span>
      <span className="flex shrink-0 items-center gap-2 text-xs text-slate-500">
        {entry.activeItems} active
        {entry.blockedItems > 0 && ` · ${entry.blockedItems} blocked`}
        {entry.overdueItems > 0 && ` · ${entry.overdueItems} overdue`}
        {entry.overloaded && (
          <span className="rounded-full bg-rose-100 px-2.5 py-1 text-xs font-semibold text-rose-700">
            overloaded
          </span>
        )}
      </span>
    </li>
  );
}

function AttentionInbox({ entries, slug }: { entries: readonly AttentionItem[]; slug: string }) {
  if (entries.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/80 px-4 py-6 text-sm text-slate-600">
        Nothing waiting for a look.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {(['NEEDS_ACTION', 'WAITING', 'FYI'] as const satisfies readonly AttentionCategory[]).map(
        (category) => {
          const inCategory = entries.filter((entry) => entry.category === category);
          if (inCategory.length === 0) return null;

          return (
            <div key={category} className="flex flex-col gap-2">
              <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                {attentionCategoryLabel(category)}
              </h3>
              <ul className="flex flex-col gap-3">
                {inCategory.map((entry) => (
                  <li key={entry.workItemId}>
                    <Link
                      href={`/org/${slug}/work#${entry.workItemId}`}
                      className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white/80 px-4 py-4 transition hover:-translate-y-0.5 hover:border-sky-200 hover:shadow-lg"
                    >
                      <span className="truncate font-medium text-slate-800">{entry.headline}</span>
                      <span className="shrink-0 text-xs text-slate-500">{entry.detail}</span>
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
