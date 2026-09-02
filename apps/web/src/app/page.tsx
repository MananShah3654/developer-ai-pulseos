import {
  Activity,
  ArrowRight,
  BrainCircuit,
  GitBranch,
  Plus,
  ShieldCheck,
  Sparkles,
  Workflow,
} from 'lucide-react';
import Link from 'next/link';

import { APP_NAME } from '@pulseos/shared';

import { Button } from '@/components/ui/button';
import { getIdentity, getMyOrganizations } from '@/server/request-context';

export const dynamic = 'force-dynamic';

const stats = [
  {
    label: 'Decision queues',
    value: '1 view',
    note: 'Approvals, blockers, and next moves stay in one operating surface.',
  },
  {
    label: 'Developer flow',
    value: 'Low noise',
    note: 'Focus screens separate shipping work from oversight chatter.',
  },
  {
    label: 'AI controls',
    value: 'Human-gated',
    note: 'Generated actions remain reviewable before anything writes externally.',
  },
] as const;

const pillars = [
  {
    icon: BrainCircuit,
    title: 'AI that stays accountable',
    body: 'Route generated work through approvals, audit trails, and organization-aware context instead of blind automation.',
  },
  {
    icon: Workflow,
    title: 'Execution view built for teams',
    body: 'Projects, work items, meetings, docs, and integrations all point back to delivery instead of living in separate tabs.',
  },
  {
    icon: GitBranch,
    title: 'Signals developers can act on',
    body: 'Surface blockers, review state, and project risk in language engineers can scan in seconds.',
  },
] as const;

export default async function HomePage() {
  const identity = await getIdentity();
  const organizations = identity === null ? [] : await getMyOrganizations();

  return (
    <main className="relative overflow-hidden">
      <div className="mx-auto flex min-h-screen max-w-7xl flex-col gap-10 px-6 py-8 lg:gap-14 lg:py-10">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="eyebrow">
            <Activity className="size-4" />
            Developer execution OS
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {identity === null ? (
              <Button variant="outline" asChild>
                <Link href="/sign-in">Sign in</Link>
              </Button>
            ) : (
              <span className="rounded-full border border-slate-200/80 bg-white/70 px-4 py-2 text-sm text-slate-600">
                Signed in as {identity.email}
              </span>
            )}

            <Button asChild>
              <Link href={identity === null ? '/sign-in' : '/org/new'}>
                {identity === null ? 'Launch workspace' : 'New organization'}
                <ArrowRight />
              </Link>
            </Button>
          </div>
        </header>

        <section className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="shell-panel-strong flex flex-col gap-8 p-7 lg:p-10">
            <div className="space-y-5">
              <div className="eyebrow">
                <Sparkles className="size-4" />
                Built for teams shipping with AI
              </div>
              <div className="space-y-4">
                <h1 className="max-w-3xl text-5xl font-semibold tracking-tight text-balance text-slate-950 lg:text-6xl">
                  {APP_NAME} gives developers a calmer way to run fast-moving work.
                </h1>
                <p className="max-w-2xl text-lg leading-8 text-slate-600">
                  One product surface for projects, decisions, delivery risk, AI proposals, and
                  team focus so engineers can spend less time hunting context and more time
                  shipping.
                </p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              {stats.map((stat) => (
                <div key={stat.label} className="metric-tile">
                  <p className="text-sm font-medium text-slate-500">{stat.label}</p>
                  <p className="mt-3 text-2xl font-semibold text-slate-950">{stat.value}</p>
                  <p className="mt-2 text-sm leading-6 text-slate-600">{stat.note}</p>
                </div>
              ))}
            </div>
          </div>

          <aside className="flex flex-col gap-5">
            <div className="shell-panel p-6">
              <div className="flex items-center gap-3 text-slate-700">
                <span className="rounded-full bg-emerald-100 p-2 text-emerald-700">
                  <ShieldCheck className="size-4" />
                </span>
                <div>
                  <p className="font-semibold">Operator-grade safety rails</p>
                  <p className="text-sm text-slate-500">
                    AI actions stay reviewable before they touch Jira, GitHub, or team workflows.
                  </p>
                </div>
              </div>
            </div>

            <div className="shell-panel flex flex-col gap-4 p-6">
              <div className="space-y-1">
                <p className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500">
                  Your workspaces
                </p>
                <h2 className="text-2xl font-semibold text-slate-950">
                  {identity === null ? 'See exactly where to start' : 'Jump back into delivery'}
                </h2>
              </div>

              {identity === null ? (
                <div className="grid gap-3">
                  {[
                    'Sign in with email or Google and establish a secure session.',
                    'Create an organization for a team, client, or product line.',
                    'Move into projects, work queues, approvals, and delivery signals.',
                  ].map((step, index) => (
                    <div
                      key={step}
                      className="rounded-2xl border border-slate-200/80 bg-slate-50/80 px-4 py-4"
                    >
                      <p className="text-sm font-medium text-slate-500">Step {index + 1}</p>
                      <p className="mt-1 text-sm leading-6 text-slate-700">{step}</p>
                    </div>
                  ))}
                </div>
              ) : organizations.length > 0 ? (
                <ul className="grid gap-3">
                  {organizations.map(({ organization, role }) => (
                    <li key={organization.id}>
                      <Link
                        href={`/org/${organization.slug}`}
                        className="group flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white/80 px-4 py-4 transition hover:-translate-y-0.5 hover:border-sky-200 hover:shadow-lg"
                      >
                        <div>
                          <p className="font-semibold text-slate-950">{organization.name}</p>
                          <p className="mt-1 text-sm text-slate-500">{role}</p>
                        </div>
                        <ArrowRight className="size-4 text-slate-400 transition group-hover:text-sky-600" />
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/80 px-4 py-6 text-sm text-slate-600">
                  No organizations yet. Create one and the full execution cockpit will open here.
                </div>
              )}

              {identity !== null && (
                <div className="flex flex-wrap gap-3">
                  <Button asChild>
                    <Link href="/org/new">
                      <Plus />
                      Create organization
                    </Link>
                  </Button>
                </div>
              )}
            </div>
          </aside>
        </section>

        <section className="grid gap-5 lg:grid-cols-3">
          {pillars.map((pillar) => (
            <article key={pillar.title} className="shell-panel flex flex-col gap-4 p-6">
              <span className="w-fit rounded-2xl bg-slate-950 p-3 text-white">
                <pillar.icon className="size-5" />
              </span>
              <div className="space-y-2">
                <h2 className="text-xl font-semibold text-slate-950">{pillar.title}</h2>
                <p className="text-sm leading-6 text-slate-600">{pillar.body}</p>
              </div>
            </article>
          ))}
        </section>
      </div>
    </main>
  );
}
