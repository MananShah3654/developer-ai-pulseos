'use client';

import { Bot, CheckCircle2, PauseCircle, PlayCircle, Plus, Sparkles, Wrench } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  agentJobStatusLabel,
  codingRunStatusLabel,
  workforceStatusClassName,
  type AgentJobStatus,
  type CodingRunStatus,
} from '@/lib/workforce-status';

type AgentStatus = 'DRAFT' | 'TESTING' | 'ACTIVE' | 'PAUSED' | 'RETIRED';
type RiskCategory = 'READ_ONLY' | 'WRITE_INTERNAL' | 'WRITE_EXTERNAL';
type ApprovalPolicy = 'AUTO_ALLOWED' | 'REQUIRES_APPROVAL' | 'FORBIDDEN';
type Connector = 'JIRA' | 'GITHUB' | 'CONFLUENCE' | 'SLACK' | 'TEAMS' | 'LOOM' | 'OUTLOOK' | 'GMAIL';

export interface WorkforceSkillTemplate {
  name: string;
  actionType: string | null;
  description: string;
  requiredConnectors: readonly Connector[];
  riskCategory: RiskCategory;
  approvalPolicy: ApprovalPolicy;
}

export interface WorkforceRoleTemplate {
  key: string;
  name: string;
  description: string;
  instructions: string;
  suggestedPermissions: readonly string[];
  suggestedSkills: readonly WorkforceSkillTemplate[];
}

export interface WorkforceSkill {
  id: string;
  name: string;
  actionType: string | null;
  description: string;
  requiredConnectors: readonly Connector[];
  riskCategory: RiskCategory;
  approvalPolicy: ApprovalPolicy;
  evaluationStatus: 'UNEVALUATED' | 'PASSING' | 'FAILING';
}

export interface WorkforceAgent {
  id: string;
  name: string;
  roleTemplate: string | null;
  version: number;
  status: AgentStatus;
  instructions: string;
  skillIds: readonly string[];
  permissions: readonly string[];
  requiredConnectors: readonly Connector[];
  budget: { maxRequestsPerDay: number | null; maxCostUsdPerMonth: number | null };
  managerId: string | null;
  allowedTransitions: AgentStatus[];
}

interface AgentActivityJob {
  id: string;
  jobType: string;
  status: AgentJobStatus;
  updatedAt: string;
  correlationId: string;
}

interface AgentActivityCodingRun {
  id: string;
  status: CodingRunStatus;
  workItemId: string;
  pullRequestUrl: string | null;
  updatedAt: string;
}

interface AgentActivity {
  jobs: readonly AgentActivityJob[];
  codingRuns: readonly AgentActivityCodingRun[];
}

const STATUS_LABEL: Record<AgentStatus, string> = {
  DRAFT: 'Draft',
  TESTING: 'Testing',
  ACTIVE: 'Active',
  PAUSED: 'Paused',
  RETIRED: 'Retired',
};

function statusClassName(status: AgentStatus) {
  switch (status) {
    case 'ACTIVE':
      return 'bg-emerald-50 text-emerald-700';
    case 'TESTING':
      return 'bg-sky-50 text-sky-700';
    case 'PAUSED':
      return 'bg-amber-50 text-amber-700';
    case 'RETIRED':
      return 'bg-slate-100 text-slate-500';
    case 'DRAFT':
      return 'bg-slate-100 text-slate-600';
  }
}

export function WorkforceWorkspace({
  slug,
  canManage,
  assignablePermissions,
  roleTemplates,
  skillDefinitions,
  agentDefinitions,
}: {
  slug: string;
  canManage: boolean;
  assignablePermissions: readonly string[];
  roleTemplates: readonly WorkforceRoleTemplate[];
  skillDefinitions: readonly WorkforceSkill[];
  agentDefinitions: readonly WorkforceAgent[];
}) {
  const [tab, setTab] = useState<'employees' | 'skills'>('employees');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  const selected = agentDefinitions.find((agent) => agent.id === selectedId) ?? null;

  return (
    <main className="flex flex-col gap-6">
      <section className="shell-panel-strong grid gap-6 p-8 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="space-y-4">
          <div className="eyebrow">
            <Bot className="size-4" />
            AI Workforce
          </div>
          <div className="space-y-3">
            <h1 className="text-4xl font-semibold tracking-tight text-balance text-slate-950">
              Governed AI employees, not hard-coded prompts
            </h1>
            <p className="max-w-2xl text-base leading-7 text-slate-600">
              Define, version, and activate AI employees with explicit skills, permissions, and
              budget. Nothing here executes yet — this is the configuration layer goal planning
              and delegation (coming soon) will assign work through.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <MetricTile label="Employees" value={agentDefinitions.length} icon={Bot} />
          <MetricTile
            label="Active"
            value={agentDefinitions.filter((a) => a.status === 'ACTIVE').length}
            icon={CheckCircle2}
          />
          <MetricTile label="Skills" value={skillDefinitions.length} icon={Wrench} />
        </div>
      </section>

      <section className="shell-panel p-2">
        <div className="flex flex-wrap items-center gap-2 p-2">
          {(['employees', 'skills'] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setTab(key);
                setSelectedId(null);
                setShowCreate(false);
              }}
              className={`rounded-full px-4 py-2 text-sm font-medium transition ${
                tab === key ? 'bg-slate-950 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {key === 'employees' ? 'Employees' : 'Skills'}
            </button>
          ))}

          {canManage && (
            <Button className="ml-auto rounded-full" onClick={() => setShowCreate((value) => !value)}>
              <Plus className="size-4" />
              {tab === 'employees' ? 'Hire AI employee' : 'New skill'}
            </Button>
          )}
        </div>
      </section>

      {showCreate && tab === 'employees' && (
        <CreateAgentForm
          slug={slug}
          roleTemplates={roleTemplates}
          assignablePermissions={assignablePermissions}
          skillDefinitions={skillDefinitions}
          onDone={() => setShowCreate(false)}
        />
      )}

      {showCreate && tab === 'skills' && (
        <CreateSkillForm slug={slug} onDone={() => setShowCreate(false)} />
      )}

      {tab === 'employees' ? (
        <div className="grid gap-5 xl:grid-cols-[0.9fr_1.1fr]">
          <section className="shell-panel p-5">
            {agentDefinitions.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 px-4 py-6 text-sm text-slate-500">
                No AI employees yet. Hire one from a role template to get started.
              </div>
            ) : (
              <ul className="flex flex-col gap-3">
                {agentDefinitions.map((agent) => (
                  <li key={agent.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(agent.id)}
                      className={`w-full rounded-[1.3rem] border p-4 text-left transition ${
                        selectedId === agent.id
                          ? 'border-sky-300 bg-sky-50/60 shadow-sm'
                          : 'border-slate-200/80 bg-white/90 hover:border-sky-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <p className="truncate font-semibold text-slate-950">{agent.name}</p>
                        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusClassName(agent.status)}`}>
                          {STATUS_LABEL[agent.status]}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        v{agent.version} · {agent.skillIds.length} skill(s) · {agent.permissions.length} permission(s)
                      </p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="shell-panel p-6">
            {selected === null ? (
              <div className="flex h-full min-h-[16rem] items-center justify-center text-center text-sm text-slate-500">
                Select an AI employee to inspect its configuration.
              </div>
            ) : (
              <AgentDetail
                key={selected.id}
                slug={slug}
                agent={selected}
                canManage={canManage}
                skillDefinitions={skillDefinitions}
              />
            )}
          </section>
        </div>
      ) : (
        <section className="shell-panel p-5">
          {skillDefinitions.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 px-4 py-6 text-sm text-slate-500">
              No skills yet.
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {skillDefinitions.map((skill) => (
                <div key={skill.id} className="rounded-2xl border border-slate-200/80 bg-white/90 p-4">
                  <p className="font-semibold text-slate-950">{skill.name}</p>
                  {skill.actionType !== null && (
                    <p className="mt-1 font-mono text-xs text-slate-500">{skill.actionType}</p>
                  )}
                  <p className="mt-2 text-sm leading-6 text-slate-600">{skill.description}</p>
                  <div className="mt-3 flex flex-wrap gap-2 text-xs font-medium">
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-600">
                      {skill.riskCategory}
                    </span>
                    <span className="rounded-full bg-sky-50 px-2.5 py-1 text-sky-700">
                      {skill.approvalPolicy}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-500">
                      {skill.evaluationStatus}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </main>
  );
}

function AgentDetail({
  slug,
  agent,
  canManage,
  skillDefinitions,
}: {
  slug: string;
  agent: WorkforceAgent;
  canManage: boolean;
  skillDefinitions: readonly WorkforceSkill[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [skillIds, setSkillIds] = useState<string[]>([...agent.skillIds]);
  const [activity, setActivity] = useState<AgentActivity | null>(null);

  useEffect(() => {
    let cancelled = false;

    fetch(`/api/org/${slug}/agents/${agent.id}/activity`)
      .then((response) => (response.ok ? (response.json() as Promise<AgentActivity>) : null))
      .then((data) => {
        if (!cancelled) setActivity(data);
      })
      .catch(() => {
        if (!cancelled) setActivity(null);
      });

    return () => {
      cancelled = true;
    };
  }, [slug, agent.id]);

  async function transition(status: AgentStatus) {
    setBusy(true);
    setError(null);

    const response = await fetch(`/api/org/${slug}/agents/${agent.id}/status`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ status }),
    });

    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
      setError(body?.error?.message ?? 'That change was rejected.');
      setBusy(false);
      return;
    }

    setBusy(false);
    router.refresh();
  }

  async function saveSkills() {
    setBusy(true);
    setError(null);

    const response = await fetch(`/api/org/${slug}/agents/${agent.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ skillIds }),
    });

    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
      setError(body?.error?.message ?? 'Could not save skills.');
      setBusy(false);
      return;
    }

    setBusy(false);
    router.refresh();
  }

  const editable = agent.status === 'DRAFT' || agent.status === 'TESTING';

  return (
    <div className="flex flex-col gap-6">
      <div>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-2xl font-semibold text-slate-950">{agent.name}</h2>
            <p className="mt-1 text-sm text-slate-500">
              v{agent.version} {agent.roleTemplate !== null && `· ${agent.roleTemplate} template`}
            </p>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-medium ${statusClassName(agent.status)}`}>
            {STATUS_LABEL[agent.status]}
          </span>
        </div>

        {error !== null && (
          <p role="alert" className="mt-2 text-sm text-red-600">
            {error}
          </p>
        )}

        {canManage && agent.allowedTransitions.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {agent.allowedTransitions.map((status) => (
              <Button
                key={status}
                type="button"
                variant={status === 'RETIRED' ? 'outline' : 'default'}
                disabled={busy}
                onClick={() => void transition(status)}
              >
                {status === 'ACTIVE' ? <PlayCircle className="size-4" /> : status === 'PAUSED' ? <PauseCircle className="size-4" /> : null}
                Move to {STATUS_LABEL[status]}
              </Button>
            ))}
          </div>
        )}
      </div>

      {agent.instructions.length > 0 && (
        <Panel title="Instructions">
          <p className="whitespace-pre-wrap text-sm leading-6 text-slate-600">{agent.instructions}</p>
        </Panel>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Panel title="Permissions">
          {agent.permissions.length === 0 ? (
            <p className="text-sm text-slate-500">No permissions assigned.</p>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {agent.permissions.map((permission) => (
                <li key={permission} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-mono text-slate-700">
                  {permission}
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Budget">
          <p className="text-sm text-slate-600">
            {agent.budget.maxRequestsPerDay === null ? 'No daily request limit' : `${agent.budget.maxRequestsPerDay} requests/day`}
          </p>
          <p className="mt-1 text-sm text-slate-600">
            {agent.budget.maxCostUsdPerMonth === null ? 'No monthly cost limit' : `$${agent.budget.maxCostUsdPerMonth}/month`}
          </p>
        </Panel>
      </div>

      <Panel title="Skills">
        {skillDefinitions.length === 0 ? (
          <p className="text-sm text-slate-500">No skills exist yet — create one from the Skills tab.</p>
        ) : (
          <div className="space-y-2">
            {skillDefinitions.map((skill) => (
              <label key={skill.id} className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  disabled={!canManage || !editable}
                  checked={skillIds.includes(skill.id)}
                  onChange={(event) =>
                    setSkillIds((current) =>
                      event.target.checked ? [...current, skill.id] : current.filter((id) => id !== skill.id),
                    )
                  }
                />
                {skill.name}
                <span className="text-xs text-slate-400">({skill.approvalPolicy})</span>
              </label>
            ))}
            {canManage && editable && (
              <Button type="button" variant="ghost" disabled={busy} onClick={() => void saveSkills()}>
                Save skills
              </Button>
            )}
            {!editable && (
              <p className="text-xs text-slate-400">
                Pause this employee back to Draft to change its skills.
              </p>
            )}
          </div>
        )}
      </Panel>

      <Panel title="Current runs and history">
        {activity === null ? (
          <p className="text-sm text-slate-500">Loading activity…</p>
        ) : activity.jobs.length === 0 && activity.codingRuns.length === 0 ? (
          <p className="text-sm text-slate-500">
            No durable job or coding run has been assigned to this employee yet.
          </p>
        ) : (
          <ul className="space-y-2">
            {activity.jobs.map((job) => {
              const label = agentJobStatusLabel(job.status);
              return (
                <li
                  key={job.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white/85 px-3 py-2 text-sm"
                >
                  <span className="truncate text-slate-700">{job.jobType}</span>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${workforceStatusClassName(label)}`}>
                    {label}
                  </span>
                </li>
              );
            })}
            {activity.codingRuns.map((run) => {
              const label = codingRunStatusLabel(run.status);
              return (
                <li
                  key={run.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white/85 px-3 py-2 text-sm"
                >
                  <span className="truncate text-slate-700">
                    Coding run
                    {run.pullRequestUrl !== null && (
                      <>
                        {' — '}
                        <a
                          href={run.pullRequestUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-sky-700 underline underline-offset-2"
                        >
                          pull request
                        </a>
                      </>
                    )}
                  </span>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${workforceStatusClassName(label)}`}>
                    {label}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </div>
  );
}

function CreateAgentForm({
  slug,
  roleTemplates,
  assignablePermissions,
  skillDefinitions,
  onDone,
}: {
  slug: string;
  roleTemplates: readonly WorkforceRoleTemplate[];
  assignablePermissions: readonly string[];
  skillDefinitions: readonly WorkforceSkill[];
  onDone: () => void;
}) {
  const router = useRouter();
  const [templateKey, setTemplateKey] = useState('');
  const [name, setName] = useState('');
  const [instructions, setInstructions] = useState('');
  const [permissions, setPermissions] = useState<string[]>([]);
  const [maxRequestsPerDay, setMaxRequestsPerDay] = useState('');
  const [maxCostUsdPerMonth, setMaxCostUsdPerMonth] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function applyTemplate(key: string) {
    setTemplateKey(key);
    const template = roleTemplates.find((entry) => entry.key === key);
    if (template === undefined) return;

    setName(template.name);
    setInstructions(template.instructions);
    setPermissions([...template.suggestedPermissions].filter((p) => assignablePermissions.includes(p)));
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);

    const response = await fetch(`/api/org/${slug}/agents`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name,
        instructions,
        permissions,
        roleTemplate: templateKey.length > 0 ? templateKey : null,
        budget: {
          maxRequestsPerDay: maxRequestsPerDay.trim().length > 0 ? Number(maxRequestsPerDay) : null,
          maxCostUsdPerMonth: maxCostUsdPerMonth.trim().length > 0 ? Number(maxCostUsdPerMonth) : null,
        },
      }),
    });

    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
      setError(body?.error?.message ?? 'Could not create that AI employee.');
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
        <Sparkles className="size-4" />
        Hire AI employee
      </div>

      <form onSubmit={(event) => void handleSubmit(event)} className="mt-4 flex flex-col gap-4">
        <label className="flex flex-col gap-2 text-sm font-medium text-slate-700">
          Start from a template (optional)
          <select
            value={templateKey}
            onChange={(event) => applyTemplate(event.target.value)}
            className="border-input h-10 rounded-xl border bg-white px-3 text-sm"
          >
            <option value="">Blank</option>
            {roleTemplates.map((template) => (
              <option key={template.key} value={template.key}>
                {template.name}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-2 text-sm font-medium text-slate-700">
          Name
          <input
            required
            minLength={2}
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="border-input h-10 rounded-xl border bg-white px-3 text-sm"
          />
        </label>

        <label className="flex flex-col gap-2 text-sm font-medium text-slate-700">
          Instructions
          <textarea
            rows={3}
            value={instructions}
            onChange={(event) => setInstructions(event.target.value)}
            className="border-input w-full rounded-xl border bg-white px-3 py-2 text-sm"
          />
        </label>

        <div>
          <p className="text-sm font-medium text-slate-700">
            Permissions — only permissions you hold yourself can be assigned
          </p>
          <div className="mt-2 flex flex-wrap gap-3">
            {assignablePermissions.map((permission) => (
              <label key={permission} className="flex items-center gap-1.5 text-xs font-mono text-slate-600">
                <input
                  type="checkbox"
                  checked={permissions.includes(permission)}
                  onChange={(event) =>
                    setPermissions((current) =>
                      event.target.checked ? [...current, permission] : current.filter((p) => p !== permission),
                    )
                  }
                />
                {permission}
              </label>
            ))}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-2 text-sm font-medium text-slate-700">
            Budget — max requests/day (optional)
            <input
              type="number"
              min={0}
              value={maxRequestsPerDay}
              onChange={(event) => setMaxRequestsPerDay(event.target.value)}
              placeholder="No limit"
              className="border-input h-10 rounded-xl border bg-white px-3 text-sm"
            />
          </label>
          <label className="flex flex-col gap-2 text-sm font-medium text-slate-700">
            Budget — max cost $/month (optional)
            <input
              type="number"
              min={0}
              value={maxCostUsdPerMonth}
              onChange={(event) => setMaxCostUsdPerMonth(event.target.value)}
              placeholder="No limit"
              className="border-input h-10 rounded-xl border bg-white px-3 text-sm"
            />
          </label>
        </div>

        {skillDefinitions.length === 0 && (
          <p className="text-xs text-slate-400">
            No skills exist yet — create the employee first, then assign skills once you&apos;ve
            added some from the Skills tab.
          </p>
        )}

        {error !== null && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}

        <div className="flex gap-2">
          <Button type="submit" disabled={pending}>
            {pending ? 'Creating...' : 'Create (Draft)'}
          </Button>
          <Button type="button" variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        </div>
      </form>
    </section>
  );
}

function CreateSkillForm({ slug, onDone }: { slug: string; onDone: () => void }) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [actionType, setActionType] = useState('');
  const [description, setDescription] = useState('');
  const [riskCategory, setRiskCategory] = useState<RiskCategory>('READ_ONLY');
  const [approvalPolicy, setApprovalPolicy] = useState<ApprovalPolicy>('AUTO_ALLOWED');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);

    const response = await fetch(`/api/org/${slug}/skills`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name,
        actionType: actionType.length > 0 ? actionType : null,
        description,
        riskCategory,
        approvalPolicy,
      }),
    });

    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
      setError(body?.error?.message ?? 'Could not create that skill.');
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
        <Wrench className="size-4" />
        New skill
      </div>

      <form onSubmit={(event) => void handleSubmit(event)} className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-2 text-sm font-medium text-slate-700">
          Name
          <input
            required
            minLength={2}
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="border-input h-10 rounded-xl border bg-white px-3 text-sm"
          />
        </label>

        <label className="flex flex-col gap-2 text-sm font-medium text-slate-700">
          Action type (optional)
          <input
            value={actionType}
            onChange={(event) => setActionType(event.target.value)}
            placeholder="e.g. jira.createIssue"
            className="border-input h-10 rounded-xl border bg-white px-3 text-sm font-mono"
          />
        </label>

        <label className="flex flex-col gap-2 text-sm font-medium text-slate-700 sm:col-span-2">
          Description
          <textarea
            rows={2}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            className="border-input w-full rounded-xl border bg-white px-3 py-2 text-sm"
          />
        </label>

        <label className="flex flex-col gap-2 text-sm font-medium text-slate-700">
          Risk category
          <select
            value={riskCategory}
            onChange={(event) => setRiskCategory(event.target.value as RiskCategory)}
            className="border-input h-10 rounded-xl border bg-white px-3 text-sm"
          >
            <option value="READ_ONLY">Read only</option>
            <option value="WRITE_INTERNAL">Write internal</option>
            <option value="WRITE_EXTERNAL">Write external</option>
          </select>
        </label>

        <label className="flex flex-col gap-2 text-sm font-medium text-slate-700">
          Approval policy
          <select
            value={approvalPolicy}
            onChange={(event) => setApprovalPolicy(event.target.value as ApprovalPolicy)}
            className="border-input h-10 rounded-xl border bg-white px-3 text-sm"
          >
            <option value="AUTO_ALLOWED">Auto-allowed</option>
            <option value="REQUIRES_APPROVAL">Requires approval</option>
            <option value="FORBIDDEN">Forbidden</option>
          </select>
        </label>

        {error !== null && (
          <p role="alert" className="text-sm text-red-600 sm:col-span-2">
            {error}
          </p>
        )}

        <div className="flex gap-2 sm:col-span-2">
          <Button type="submit" disabled={pending}>
            {pending ? 'Creating...' : 'Create skill'}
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

function MetricTile({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: number;
}) {
  return (
    <div className="rounded-[1.4rem] border border-white/70 bg-white/80 p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <span className="rounded-2xl bg-slate-100 p-3 text-slate-700">
          <Icon className="size-4" />
        </span>
        <span className="text-3xl font-semibold tabular-nums text-slate-950">{value}</span>
      </div>
      <p className="mt-4 text-sm font-medium text-slate-600">{label}</p>
    </div>
  );
}
