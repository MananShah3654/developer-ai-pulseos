'use client';

import type { Priority, WorkItemStatus } from '@pulseos/domain';
import { AlertTriangle, Bug, CheckCircle2, FlaskConical, ListChecks, Sparkles } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { codingRunStatusLabel, workforceStatusClassName, type CodingRunStatus } from '@/lib/workforce-status';

export interface QaAcceptanceCriterion {
  id: string;
  text: string;
  satisfied: boolean;
}

export interface QaEvidence {
  sourceType: string;
  sourceId: string;
  timestampStartSeconds: number | null;
  timestampEndSeconds: number | null;
  pageNumber: number | null;
  summary: string | null;
}

export interface QaRequirement {
  id: string;
  title: string;
  description: string;
  acceptanceCriteria: QaAcceptanceCriterion[];
  evidence: QaEvidence[];
  updatedAt: string;
}

export interface QaExternalLink {
  type: string;
  externalId: string;
  url: string | null;
}

export interface QaItem {
  id: string;
  title: string;
  description: string | null;
  status: WorkItemStatus;
  priority: Priority;
  projectId: string;
  projectName: string;
  failedTestCount: number;
  externalLinks: readonly QaExternalLink[];
  allowedTransitions: WorkItemStatus[];
}

interface TestScenario {
  title: string;
  steps: string[];
  expectedResult: string;
}

interface BugProposal {
  title: string;
  description: string;
  stepsToReproduce: string[];
  expectedBehavior: string | null;
  actualBehavior: string | null;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  confidence: number;
}

interface DuplicateCandidate {
  source: 'INTERNAL_WORK_ITEM' | 'JIRA_ISSUE';
  id: string;
  title: string;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
}

const BUCKETS = [
  {
    key: 'ready',
    title: 'Ready to Test',
    note: 'Newly built work waiting for a first test pass.',
    icon: ListChecks,
    match: (item: QaItem) => item.status === 'READY_FOR_QA' && item.failedTestCount === 0,
  },
  {
    key: 'testing',
    title: 'Testing',
    note: 'Currently being worked through.',
    icon: FlaskConical,
    match: (item: QaItem) => item.status === 'TESTING',
  },
  {
    key: 'failed',
    title: 'Failed',
    note: 'A test failed — waiting on a fix.',
    icon: AlertTriangle,
    match: (item: QaItem) => item.status === 'FAILED',
  },
  {
    key: 'retest',
    title: 'Retest',
    note: 'Fixed and back for another pass.',
    icon: Bug,
    match: (item: QaItem) => item.status === 'READY_FOR_QA' && item.failedTestCount > 0,
  },
  {
    key: 'release',
    title: 'Release Ready',
    note: 'Passed testing.',
    icon: CheckCircle2,
    match: (item: QaItem) => item.status === 'DONE',
  },
] as const;

/**
 * The QA workspace (§35, Milestone 11): five status views, and a task view
 * that surfaces requirement/acceptance-criteria/evidence/PR context inline
 * so a tester never has to leave the flow to report a failure.
 */
export interface QaCodingRun {
  id: string;
  status: 'PENDING' | 'PROVISIONING' | 'RUNNING' | 'AWAITING_APPROVAL' | 'PR_PROPOSED' | 'FAILED' | 'CANCELLED' | 'TIMED_OUT';
  pullRequestUrl: string | null;
  updatedAt: string;
}

export function QaWorkspace({
  slug,
  canReportBug,
  canSuggestTests,
  canChangeStatus,
  requirementsByProject,
  codingRunsByWorkItem,
  items,
}: {
  slug: string;
  canReportBug: boolean;
  canSuggestTests: boolean;
  canChangeStatus: boolean;
  requirementsByProject: Record<string, QaRequirement[]>;
  codingRunsByWorkItem: Record<string, QaCodingRun[]>;
  items: QaItem[];
}) {
  const [activeBucket, setActiveBucket] = useState<(typeof BUCKETS)[number]['key']>('ready');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const counts = Object.fromEntries(BUCKETS.map((bucket) => [bucket.key, items.filter(bucket.match).length]));
  const bucket = BUCKETS.find((entry) => entry.key === activeBucket)!;
  const visible = items.filter(bucket.match);
  const selected = items.find((item) => item.id === selectedId) ?? null;

  return (
    <main className="flex flex-col gap-6">
      <section className="shell-panel-strong grid gap-6 p-8 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="space-y-4">
          <div className="eyebrow">
            <FlaskConical className="size-4" />
            QA workspace
          </div>
          <div className="space-y-3">
            <h1 className="text-4xl font-semibold tracking-tight text-balance text-slate-950">
              Turn a failed test into an evidenced bug
            </h1>
            <p className="max-w-2xl text-base leading-7 text-slate-600">
              Requirement, acceptance criteria, and implementation context are already here — AI
              suggests tests and structures failure reports, but you stay the decision-maker on
              pass/fail.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {BUCKETS.map((entry) => (
            <div key={entry.key} className="rounded-[1.4rem] border border-white/70 bg-white/80 p-4 shadow-sm">
              <span className="rounded-2xl bg-slate-100 p-2.5 text-slate-700">
                <entry.icon className="size-4" />
              </span>
              <p className="mt-3 text-2xl font-semibold tabular-nums text-slate-950">
                {counts[entry.key]}
              </p>
              <p className="mt-1 text-xs font-medium text-slate-600">{entry.title}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="shell-panel p-2">
        <div className="flex flex-wrap gap-2 p-2">
          {BUCKETS.map((entry) => (
            <button
              key={entry.key}
              type="button"
              onClick={() => {
                setActiveBucket(entry.key);
                setSelectedId(null);
              }}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition ${
                activeBucket === entry.key
                  ? 'bg-slate-950 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <entry.icon className="size-4" />
              {entry.title}
              <span className="rounded-full bg-white/20 px-2 py-0.5 text-xs">{counts[entry.key]}</span>
            </button>
          ))}
        </div>
      </section>

      <div className="grid gap-5 xl:grid-cols-[0.9fr_1.1fr]">
        <section className="shell-panel p-5">
          <p className="text-sm leading-6 text-slate-500">{bucket.note}</p>

          {visible.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-dashed border-slate-300 px-4 py-6 text-sm text-slate-500">
              Nothing in this view.
            </div>
          ) : (
            <ul className="mt-4 flex flex-col gap-3">
              {visible.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(item.id)}
                    className={`w-full rounded-[1.3rem] border p-4 text-left transition ${
                      selectedId === item.id
                        ? 'border-sky-300 bg-sky-50/60 shadow-sm'
                        : 'border-slate-200/80 bg-white/90 hover:border-sky-200'
                    }`}
                  >
                    <p className="truncate font-semibold text-slate-950">{item.title}</p>
                    <div className="mt-2 flex flex-wrap gap-2 text-xs font-medium">
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-600">
                        {item.projectName}
                      </span>
                      <span className={`rounded-full px-2.5 py-1 ${priorityClassName(item.priority)}`}>
                        {item.priority}
                      </span>
                      {item.failedTestCount > 0 && (
                        <span className="rounded-full bg-amber-50 px-2.5 py-1 text-amber-700">
                          Failed {item.failedTestCount}x
                        </span>
                      )}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="shell-panel p-6">
          {selected === null ? (
            <div className="flex h-full min-h-[16rem] items-center justify-center text-center text-sm text-slate-500">
              Select an item to see its requirement, evidence, and testing tools.
            </div>
          ) : (
            <TaskDetail
              key={selected.id}
              slug={slug}
              item={selected}
              requirements={requirementsByProject[selected.projectId] ?? []}
              codingRuns={codingRunsByWorkItem[selected.id] ?? []}
              canReportBug={canReportBug}
              canSuggestTests={canSuggestTests}
              canChangeStatus={canChangeStatus}
            />
          )}
        </section>
      </div>
    </main>
  );
}

function TaskDetail({
  slug,
  item,
  requirements,
  codingRuns,
  canReportBug,
  canSuggestTests,
  canChangeStatus,
}: {
  slug: string;
  item: QaItem;
  requirements: QaRequirement[];
  codingRuns: QaCodingRun[];
  canReportBug: boolean;
  canSuggestTests: boolean;
  canChangeStatus: boolean;
}) {
  const router = useRouter();
  const [statusBusy, setStatusBusy] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  const [scenarios, setScenarios] = useState<TestScenario[] | null>(null);
  const [scenariosLoading, setScenariosLoading] = useState(false);
  const [scenariosError, setScenariosError] = useState<string | null>(null);

  const [failureDescription, setFailureDescription] = useState('');
  const [screenshot, setScreenshot] = useState<File | null>(null);
  const [reporting, setReporting] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [reportResult, setReportResult] = useState<{
    proposal: BugProposal;
    approvalId: string;
    duplicates: DuplicateCandidate[];
  } | null>(null);

  const relevantRequirement = [...requirements].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  )[0];
  const prLinks = item.externalLinks.filter(
    (link) => link.type === 'GITHUB_PULL_REQUEST' || link.type === 'GITHUB_COMMIT',
  );

  async function changeStatus(status: WorkItemStatus) {
    setStatusBusy(true);
    setStatusError(null);

    const response = await fetch(`/api/org/${slug}/work-items/${item.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ status }),
    });

    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
      setStatusError(body?.error?.message ?? 'That change was rejected.');
      setStatusBusy(false);
      return;
    }

    setStatusBusy(false);
    router.refresh();
  }

  async function suggestTests() {
    setScenariosLoading(true);
    setScenariosError(null);

    const response = await fetch(`/api/org/${slug}/qa/${item.id}/suggest-tests`, { method: 'POST' });

    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
      setScenariosError(body?.error?.message ?? 'Could not suggest tests right now.');
      setScenariosLoading(false);
      return;
    }

    const body = (await response.json()) as { scenarios: TestScenario[] };
    setScenarios(body.scenarios);
    setScenariosLoading(false);
  }

  async function reportFailure(event: React.FormEvent) {
    event.preventDefault();
    setReporting(true);
    setReportError(null);

    const formData = new FormData();
    formData.set('failureDescription', failureDescription);
    if (relevantRequirement !== undefined) formData.set('requirementId', relevantRequirement.id);
    if (screenshot !== null) formData.set('screenshot', screenshot);

    const response = await fetch(`/api/org/${slug}/qa/${item.id}/report-failure`, {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
      setReportError(body?.error?.message ?? 'Could not submit that report.');
      setReporting(false);
      return;
    }

    const body = (await response.json()) as {
      approval: { id: string };
      proposal: BugProposal;
      duplicates: DuplicateCandidate[];
    };
    setReportResult({ proposal: body.proposal, approvalId: body.approval.id, duplicates: body.duplicates });
    setReporting(false);
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-2xl font-semibold text-slate-950">{item.title}</h2>
            <p className="mt-1 text-sm text-slate-500">{item.projectName}</p>
          </div>

          {canChangeStatus && item.allowedTransitions.length > 0 && (
            <select
              aria-label={`Change status of ${item.title}`}
              className="border-input h-10 rounded-xl border bg-white px-3 text-sm text-slate-700"
              disabled={statusBusy}
              defaultValue=""
              onChange={(event) => {
                const next = event.target.value;
                if (next.length > 0) void changeStatus(next as WorkItemStatus);
                event.currentTarget.value = '';
              }}
            >
              <option value="">{statusBusy ? 'Saving...' : 'Move to...'}</option>
              {item.allowedTransitions.map((status) => (
                <option key={status} value={status}>
                  {formatStatus(status)}
                </option>
              ))}
            </select>
          )}
        </div>

        {statusError !== null && (
          <p role="alert" className="mt-2 text-sm text-red-600">
            {statusError}
          </p>
        )}

        {item.description !== null && item.description.length > 0 && (
          <p className="mt-4 text-sm leading-6 text-slate-600">{item.description}</p>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Panel title="Requirement & acceptance criteria">
          {relevantRequirement === undefined ? (
            <p className="text-sm leading-6 text-slate-500">
              No requirements recorded for this project yet.
            </p>
          ) : (
            <div>
              <p className="font-medium text-slate-900">{relevantRequirement.title}</p>
              <p className="mt-1 text-sm leading-6 text-slate-600">{relevantRequirement.description}</p>
              {relevantRequirement.acceptanceCriteria.length > 0 && (
                <ul className="mt-3 space-y-1.5">
                  {relevantRequirement.acceptanceCriteria.map((criterion) => (
                    <li key={criterion.id} className="flex items-start gap-2 text-sm text-slate-600">
                      <CheckCircle2
                        className={`mt-0.5 size-4 shrink-0 ${criterion.satisfied ? 'text-emerald-600' : 'text-slate-300'}`}
                      />
                      {criterion.text}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </Panel>

        <Panel title="Source evidence & implementation context">
          {relevantRequirement === undefined && prLinks.length === 0 ? (
            <p className="text-sm leading-6 text-slate-500">No linked evidence yet.</p>
          ) : (
            <div className="space-y-3">
              {relevantRequirement?.evidence.map((evidence, index) => (
                <div key={`${evidence.sourceType}-${index}`} className="text-sm text-slate-600">
                  <span className="font-medium text-slate-800">{evidence.sourceType}</span>
                  {evidence.summary !== null && <span> — {evidence.summary}</span>}
                </div>
              ))}
              {prLinks.map((link) => (
                <div key={`${link.type}-${link.externalId}`} className="text-sm text-slate-600">
                  <span className="font-medium text-slate-800">
                    {link.type === 'GITHUB_PULL_REQUEST' ? 'Pull request' : 'Commit'}
                  </span>{' '}
                  {link.url !== null ? (
                    <a href={link.url} target="_blank" rel="noreferrer" className="text-sky-700 hover:underline">
                      {link.externalId}
                    </a>
                  ) : (
                    link.externalId
                  )}
                </div>
              ))}
            </div>
          )}
        </Panel>

        {codingRuns.length > 0 && (
          <Panel title="AI employee activity">
            <div className="space-y-2">
              {codingRuns.map((run) => {
                const label = codingRunStatusLabel(run.status as CodingRunStatus);
                return (
                  <div key={run.id} className="flex items-center justify-between gap-3 text-sm">
                    <span className="text-slate-600">
                      {run.pullRequestUrl !== null ? (
                        <a href={run.pullRequestUrl} target="_blank" rel="noreferrer" className="text-sky-700 hover:underline">
                          Coding run — pull request
                        </a>
                      ) : (
                        'Coding run in progress — expected completion proof: a pull request, once opened'
                      )}
                    </span>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${workforceStatusClassName(label)}`}>
                      {label}
                    </span>
                  </div>
                );
              })}
            </div>
          </Panel>
        )}
      </div>

      <Panel
        title="Suggested tests"
        action={
          canSuggestTests && (
            <Button type="button" variant="ghost" onClick={() => void suggestTests()} disabled={scenariosLoading}>
              <Sparkles className="size-4" />
              {scenariosLoading ? 'Thinking...' : 'Suggest tests'}
            </Button>
          )
        }
      >
        {scenariosError !== null && (
          <p role="alert" className="text-sm text-red-600">
            {scenariosError}
          </p>
        )}
        {scenarios === null ? (
          <p className="text-sm leading-6 text-slate-500">
            AI can draft scenarios from the requirement and acceptance criteria above — you decide what
            to run.
          </p>
        ) : (
          <ol className="space-y-3">
            {scenarios.map((scenario, index) => (
              <li key={`${scenario.title}-${index}`} className="rounded-2xl border border-slate-200/80 bg-white/85 p-3">
                <p className="text-sm font-medium text-slate-900">{scenario.title}</p>
                <ul className="mt-1.5 list-inside list-decimal text-sm text-slate-600">
                  {scenario.steps.map((step, stepIndex) => (
                    <li key={stepIndex}>{step}</li>
                  ))}
                </ul>
                <p className="mt-1.5 text-sm text-slate-500">Expected: {scenario.expectedResult}</p>
              </li>
            ))}
          </ol>
        )}
      </Panel>

      {canReportBug && (
        <Panel title="Report a failure">
          {reportResult !== null ? (
            <div className="space-y-3">
              <p className="text-sm font-medium text-emerald-700">
                Bug proposal submitted for approval ({reportResult.approvalId}).
              </p>
              <div className="rounded-2xl border border-slate-200/80 bg-white/85 p-4">
                <p className="font-medium text-slate-900">{reportResult.proposal.title}</p>
                <p className="mt-1 text-sm leading-6 text-slate-600">{reportResult.proposal.description}</p>
                <p className="mt-2 text-xs font-medium text-slate-500">
                  Severity: {reportResult.proposal.severity}
                </p>
              </div>
              {reportResult.duplicates.length > 0 && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                  <p className="font-medium">Possible duplicates found:</p>
                  <ul className="mt-1 list-inside list-disc">
                    {reportResult.duplicates.map((duplicate) => (
                      <li key={`${duplicate.source}-${duplicate.id}`}>
                        {duplicate.title} ({duplicate.confidence})
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <p className="text-sm text-slate-500">
                An approver reviews this on the{' '}
                <a href={`/org/${slug}/approvals`} className="text-sky-700 hover:underline">
                  Approvals
                </a>{' '}
                page before the bug is created.
              </p>
            </div>
          ) : (
            <form onSubmit={(event) => void reportFailure(event)} className="space-y-3">
              <textarea
                required
                minLength={3}
                rows={4}
                placeholder="Describe what happened — what you did, what you expected, and what actually happened."
                value={failureDescription}
                onChange={(event) => setFailureDescription(event.target.value)}
                className="border-input w-full rounded-xl border bg-white px-3 py-2 text-sm"
              />
              <input
                type="file"
                accept="image/*"
                onChange={(event) => setScreenshot(event.target.files?.[0] ?? null)}
                className="text-sm text-slate-600"
              />
              {reportError !== null && (
                <p role="alert" className="text-sm text-red-600">
                  {reportError}
                </p>
              )}
              <Button type="submit" disabled={reporting}>
                <Bug className="size-4" />
                {reporting ? 'Submitting...' : 'Propose bug'}
              </Button>
            </form>
          )}
        </Panel>
      )}
    </div>
  );
}

function Panel({
  title,
  action,
  children,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white/70 p-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-slate-950">{title}</h3>
        {action}
      </div>
      <div className="mt-3">{children}</div>
    </div>
  );
}

function priorityClassName(priority: Priority) {
  switch (priority) {
    case 'CRITICAL':
      return 'bg-red-50 text-red-700';
    case 'HIGH':
      return 'bg-amber-50 text-amber-700';
    case 'MEDIUM':
      return 'bg-sky-50 text-sky-700';
    case 'LOW':
      return 'bg-emerald-50 text-emerald-700';
  }
}

function formatStatus(status: WorkItemStatus): string {
  if (status === 'READY_FOR_QA') return 'Ready for QA';

  return status
    .toLowerCase()
    .split('_')
    .map((part) => part[0]!.toUpperCase() + part.slice(1))
    .join(' ');
}
