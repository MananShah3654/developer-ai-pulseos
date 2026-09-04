'use client';

import { AlertTriangle, CheckCircle2, Plus, Sparkles, Target } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/components/ui/button';

type GoalStatus =
  | 'DRAFT'
  | 'PLANNING'
  | 'PLANNED'
  | 'APPROVED'
  | 'IN_PROGRESS'
  | 'VERIFYING'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED';

export interface WorkforceGoal {
  id: string;
  title: string;
  desiredOutcome: string;
  projectId: string | null;
  status: GoalStatus;
  verificationCriteria: readonly { id: string; text: string; satisfied: boolean }[];
}

export interface WorkforcePlannedTask {
  id: string;
  title: string;
  description: string;
  dependsOnTaskIds: readonly string[];
  requiredSkillNames: readonly string[];
  assignedAgentDefinitionId: string | null;
  assignedUserId: string | null;
  workItemId: string | null;
  status: string;
}

export interface WorkforceTaskPlan {
  id: string;
  version: number;
  status: 'PROPOSED' | 'APPROVED' | 'REJECTED' | 'SUPERSEDED';
  assumptions: readonly string[];
  risks: readonly string[];
  estimatedCostUsd: number | null;
  tasks: readonly WorkforcePlannedTask[];
  humanEdits: string | null;
}

export interface WorkforceEscalation {
  id: string;
  goalId: string;
  reason: string;
}

export type AgentNamesById = Record<string, string>;

function statusClassName(status: GoalStatus) {
  if (status === 'COMPLETED') return 'bg-emerald-50 text-emerald-700';
  if (status === 'FAILED' || status === 'CANCELLED') return 'bg-red-50 text-red-700';
  if (status === 'IN_PROGRESS' || status === 'APPROVED') return 'bg-sky-50 text-sky-700';
  if (status === 'PLANNED' || status === 'VERIFYING') return 'bg-amber-50 text-amber-700';
  return 'bg-slate-100 text-slate-600';
}

export function GoalsWorkspace({
  slug,
  canManage,
  projects,
  goals,
  plansByGoal,
  agentNamesById,
  escalations,
}: {
  slug: string;
  canManage: boolean;
  projects: { id: string; name: string }[];
  goals: WorkforceGoal[];
  plansByGoal: Record<string, WorkforceTaskPlan[]>;
  agentNamesById: AgentNamesById;
  escalations: WorkforceEscalation[];
}) {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [resolvingId, setResolvingId] = useState<string | null>(null);

  async function resolveEscalation(escalationId: string) {
    setResolvingId(escalationId);

    await fetch(`/api/org/${slug}/escalations/${escalationId}/resolve`, { method: 'POST' });

    setResolvingId(null);
    router.refresh();
  }

  const selected = goals.find((goal) => goal.id === selectedId) ?? null;

  return (
    <main className="flex flex-col gap-6">
      <section className="shell-panel-strong grid gap-6 p-8 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="space-y-4">
          <div className="eyebrow">
            <Target className="size-4" />
            AI COO — Goal Planning
          </div>
          <div className="space-y-3">
            <h1 className="text-4xl font-semibold tracking-tight text-balance text-slate-950">
              A business outcome, grounded and delegated
            </h1>
            <p className="max-w-2xl text-base leading-7 text-slate-600">
              Describe what you want done. PulseOS proposes a dependency-aware plan against real
              evidence and eligible AI employees — you approve before anything real is created.
            </p>
          </div>
        </div>

        {canManage && (
          <div className="flex items-start justify-end">
            <Button className="rounded-full" onClick={() => setShowCreate((value) => !value)}>
              <Plus className="size-4" />
              New goal
            </Button>
          </div>
        )}
      </section>

      {escalations.length > 0 && (
        <section className="shell-panel border-amber-200 bg-amber-50/60 p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-amber-800">
            <AlertTriangle className="size-4" />
            {escalations.length} open escalation(s)
          </div>
          <ul className="mt-2 space-y-2 text-sm text-amber-800">
            {escalations.map((escalation) => (
              <li key={escalation.id} className="flex items-center justify-between gap-3">
                <span>{escalation.reason}</span>
                {canManage && (
                  <Button
                    type="button"
                    variant="outline"
                    className="shrink-0 border-amber-300 text-amber-800 hover:bg-amber-100"
                    disabled={resolvingId === escalation.id}
                    onClick={() => void resolveEscalation(escalation.id)}
                  >
                    {resolvingId === escalation.id ? 'Resolving…' : 'Resolve'}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {showCreate && canManage && (
        <CreateGoalForm slug={slug} projects={projects} onDone={() => setShowCreate(false)} />
      )}

      <div className="grid gap-5 xl:grid-cols-[0.9fr_1.1fr]">
        <section className="shell-panel p-5">
          {goals.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 px-4 py-6 text-sm text-slate-500">
              No goals yet.
            </div>
          ) : (
            <ul className="flex flex-col gap-3">
              {goals.map((goal) => (
                <li key={goal.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(goal.id)}
                    className={`w-full rounded-[1.3rem] border p-4 text-left transition ${
                      selectedId === goal.id
                        ? 'border-sky-300 bg-sky-50/60 shadow-sm'
                        : 'border-slate-200/80 bg-white/90 hover:border-sky-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <p className="truncate font-semibold text-slate-950">{goal.title}</p>
                      <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusClassName(goal.status)}`}>
                        {goal.status}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-xs text-slate-500">{goal.desiredOutcome}</p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="shell-panel p-6">
          {selected === null ? (
            <div className="flex h-full min-h-[16rem] items-center justify-center text-center text-sm text-slate-500">
              Select a goal to see its plan and verification status.
            </div>
          ) : (
            <GoalDetail
              key={selected.id}
              slug={slug}
              goal={selected}
              plans={plansByGoal[selected.id] ?? []}
              agentNamesById={agentNamesById}
              canManage={canManage}
            />
          )}
        </section>
      </div>
    </main>
  );
}

function GoalDetail({
  slug,
  goal,
  plans,
  agentNamesById,
  canManage,
}: {
  slug: string;
  goal: WorkforceGoal;
  plans: WorkforceTaskPlan[];
  agentNamesById: AgentNamesById;
  canManage: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const latestPlan = plans[0] ?? null;

  async function proposePlan() {
    setBusy(true);
    setError(null);

    const response = await fetch(`/api/org/${slug}/goals/${goal.id}/plan`, { method: 'POST' });

    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
      setError(body?.error?.message ?? 'Could not propose a plan.');
      setBusy(false);
      return;
    }

    setBusy(false);
    router.refresh();
  }

  async function decidePlan(planId: string, decision: 'APPROVED' | 'REJECTED') {
    setBusy(true);
    setError(null);

    const response = await fetch(`/api/org/${slug}/plans/${planId}/decide`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ decision }),
    });

    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
      setError(body?.error?.message ?? 'Could not decide that plan.');
      setBusy(false);
      return;
    }

    setBusy(false);
    router.refresh();
  }

  async function setCriterion(criterionId: string, satisfied: boolean) {
    setBusy(true);
    setError(null);

    const response = await fetch(`/api/org/${slug}/goals/${goal.id}/criteria/${criterionId}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ satisfied }),
    });

    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
      setError(body?.error?.message ?? 'Could not update that criterion.');
      setBusy(false);
      return;
    }

    setBusy(false);
    router.refresh();
  }

  async function closeGoal() {
    setBusy(true);
    setError(null);

    const response = await fetch(`/api/org/${slug}/goals/${goal.id}/close`, { method: 'POST' });

    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
      setError(body?.error?.message ?? 'Could not close this goal — every criterion must be satisfied.');
      setBusy(false);
      return;
    }

    setBusy(false);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-2xl font-semibold text-slate-950">{goal.title}</h2>
            <p className="mt-1 text-sm text-slate-500">{goal.desiredOutcome}</p>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-medium ${statusClassName(goal.status)}`}>
            {goal.status}
          </span>
        </div>

        {error !== null && (
          <p role="alert" className="mt-2 text-sm text-red-600">
            {error}
          </p>
        )}

        {canManage && (
          <div className="mt-4 flex flex-wrap gap-2">
            <Button type="button" disabled={busy} onClick={() => void proposePlan()}>
              <Sparkles className="size-4" />
              {latestPlan === null ? 'Propose plan' : 'Re-plan'}
            </Button>
            {goal.status === 'IN_PROGRESS' && (
              <Button type="button" variant="outline" disabled={busy} onClick={() => void closeGoal()}>
                <CheckCircle2 className="size-4" />
                Close goal
              </Button>
            )}
          </div>
        )}
      </div>

      {goal.verificationCriteria.length > 0 && (
        <Panel title="Verification criteria">
          <div className="space-y-2">
            {goal.verificationCriteria.map((criterion) => (
              <label key={criterion.id} className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  disabled={!canManage}
                  checked={criterion.satisfied}
                  onChange={(event) => void setCriterion(criterion.id, event.target.checked)}
                />
                {criterion.text}
              </label>
            ))}
          </div>
        </Panel>
      )}

      {latestPlan !== null && (
        <Panel title={`Plan v${latestPlan.version} — ${latestPlan.status}`}>
          {latestPlan.assumptions.length > 0 && (
            <p className="text-xs text-slate-500">Assumptions: {latestPlan.assumptions.join('; ')}</p>
          )}
          {latestPlan.risks.length > 0 && (
            <p className="mt-1 text-xs text-slate-500">Risks: {latestPlan.risks.join('; ')}</p>
          )}
          {latestPlan.estimatedCostUsd !== null && (
            <p className="mt-1 text-xs text-slate-500">
              Estimated cost: ${latestPlan.estimatedCostUsd.toFixed(2)}
            </p>
          )}

          <ol className="mt-3 space-y-2">
            {latestPlan.tasks.map((task, index) => {
              const dependencyTitles = task.dependsOnTaskIds
                .map((depId) => latestPlan.tasks.find((candidate) => candidate.id === depId)?.title)
                .filter((title): title is string => title !== undefined);

              return (
                <li key={task.id} className="rounded-2xl border border-slate-200/80 bg-white/85 p-3">
                  <p className="text-sm font-medium text-slate-900">
                    {index + 1}. {task.title}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">{task.description}</p>
                  {dependencyTitles.length > 0 && (
                    <p className="mt-1 text-xs text-slate-400">Depends on: {dependencyTitles.join(', ')}</p>
                  )}
                  <p className="mt-1 text-xs text-slate-400">
                    {task.assignedAgentDefinitionId !== null ? (
                      <>
                        Assigned to AI employee{' '}
                        <a href={`/org/${slug}/workforce`} className="text-sky-700 underline underline-offset-2">
                          {agentNamesById[task.assignedAgentDefinitionId] ?? task.assignedAgentDefinitionId}
                        </a>
                      </>
                    ) : (
                      'Unassigned — needs a human'
                    )}
                    {task.workItemId !== null && ' · WorkItem created'}
                  </p>
                </li>
              );
            })}
          </ol>

          {canManage && latestPlan.status === 'PROPOSED' && (
            <div className="mt-4 flex gap-2">
              <Button type="button" disabled={busy} onClick={() => void decidePlan(latestPlan.id, 'APPROVED')}>
                Approve plan
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => void decidePlan(latestPlan.id, 'REJECTED')}
              >
                Reject
              </Button>
            </div>
          )}
        </Panel>
      )}

      {plans.length > 1 && (
        <Panel title="Plan history">
          <ul className="space-y-1 text-xs text-slate-500">
            {plans.slice(1).map((plan) => (
              <li key={plan.id}>
                v{plan.version} — {plan.status} ({plan.tasks.length} task(s))
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}

function CreateGoalForm({
  slug,
  projects,
  onDone,
}: {
  slug: string;
  projects: { id: string; name: string }[];
  onDone: () => void;
}) {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [desiredOutcome, setDesiredOutcome] = useState('');
  const [projectId, setProjectId] = useState('');
  const [criteria, setCriteria] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);

    const response = await fetch(`/api/org/${slug}/goals`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        title,
        desiredOutcome,
        projectId: projectId.length > 0 ? projectId : null,
        verificationCriteria: criteria
          .split('\n')
          .map((line) => line.trim())
          .filter((line) => line.length > 0),
      }),
    });

    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
      setError(body?.error?.message ?? 'Could not create that goal.');
      setPending(false);
      return;
    }

    setPending(false);
    onDone();
    router.refresh();
  }

  return (
    <section className="shell-panel p-6">
      <div className="eyebrow">
        <Target className="size-4" />
        New goal
      </div>

      <form onSubmit={(event) => void handleSubmit(event)} className="mt-4 flex flex-col gap-4">
        <label className="flex flex-col gap-2 text-sm font-medium text-slate-700">
          Title
          <input
            required
            minLength={3}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Complete Google login before Friday"
            className="border-input h-10 rounded-xl border bg-white px-3 text-sm"
          />
        </label>

        <label className="flex flex-col gap-2 text-sm font-medium text-slate-700">
          Desired outcome
          <textarea
            required
            rows={2}
            value={desiredOutcome}
            onChange={(event) => setDesiredOutcome(event.target.value)}
            className="border-input w-full rounded-xl border bg-white px-3 py-2 text-sm"
          />
        </label>

        {projects.length > 0 && (
          <label className="flex flex-col gap-2 text-sm font-medium text-slate-700">
            Project
            <select
              value={projectId}
              onChange={(event) => setProjectId(event.target.value)}
              className="border-input h-10 rounded-xl border bg-white px-3 text-sm"
            >
              <option value="">Choose a project</option>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </select>
          </label>
        )}

        <label className="flex flex-col gap-2 text-sm font-medium text-slate-700">
          Verification criteria (one per line)
          <textarea
            rows={3}
            value={criteria}
            onChange={(event) => setCriteria(event.target.value)}
            placeholder="Google OAuth sign-in works in production"
            className="border-input w-full rounded-xl border bg-white px-3 py-2 text-sm"
          />
        </label>

        {error !== null && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}

        <div className="flex gap-2">
          <Button type="submit" disabled={pending}>
            {pending ? 'Creating...' : 'Create goal'}
          </Button>
          <Button type="button" variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        </div>
      </form>
    </section>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white/70 p-4">
      <h3 className="text-sm font-semibold text-slate-950">{title}</h3>
      <div className="mt-3">{children}</div>
    </div>
  );
}
