import {
  getGitHubConnection,
  getJiraConnection,
  listJiraProjectMappings,
  listProjects,
  listTrackedGitHubRepositories,
} from '@pulseos/application';
import { Cable, CheckCircle2, GitBranch, GitFork, Workflow } from 'lucide-react';

import { getServiceDeps } from '@/server/deps';
import { getGitHubServiceForOrg } from '@/server/github';
import { requireTenantContext } from '@/server/request-context';

import { ConnectGitHubButton } from './connect-github-button';
import { ConnectJiraButton } from './connect-jira-button';
import { DisconnectGitHubButton } from './disconnect-github-button';
import { DisconnectJiraButton } from './disconnect-jira-button';
import { MapProjectForm } from './map-project-form';
import { TrackRepositoryButton } from './track-repository-button';

export const dynamic = 'force-dynamic';

function StatusBadge({ connected }: { connected: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
        connected ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'
      }`}
    >
      {connected && <CheckCircle2 className="size-3.5" />}
      {connected ? 'Connected' : 'Not connected'}
    </span>
  );
}

/**
 * Jira and GitHub connections (§26, §28, Milestones 6-7). Gated on
 * `jira.read`/`jira.write`/`github.read`/`organization.manage` inside the
 * services this page calls.
 */
export default async function IntegrationsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { ctx } = await requireTenantContext(slug);
  const deps = getServiceDeps();

  const [jiraConnection, mappings, projects, githubConnection, trackedRepos] = await Promise.all([
    getJiraConnection(deps, ctx),
    listJiraProjectMappings(deps, ctx),
    listProjects(deps, ctx),
    getGitHubConnection(deps, ctx),
    listTrackedGitHubRepositories(deps, ctx),
  ]);

  const projectsById = new Map(projects.map((project) => [project.id, project]));
  const trackedFullNames = new Set(trackedRepos.map((repo) => repo.fullName));

  const availableRepos =
    githubConnection === null ? [] : await (await getGitHubServiceForOrg(ctx)).listRepositories();
  const untrackedRepos = availableRepos.filter((repo) => !trackedFullNames.has(repo.fullName));

  return (
    <main className="flex flex-col gap-6">
      <section className="shell-panel-strong p-8">
        <div className="space-y-4">
          <div className="eyebrow">
            <Cable className="size-4" />
            Connected tools
          </div>
          <div className="space-y-3">
            <h1 className="text-4xl font-semibold tracking-tight text-balance text-slate-950">
              Integrations
            </h1>
            <p className="max-w-2xl text-base leading-7 text-slate-600">
              Connect Jira to let approved AI proposals create and update real issues. Connect
              GitHub to correlate pull requests with the Jira issues they reference.
            </p>
          </div>
        </div>
      </section>

      <section className="shell-panel p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="rounded-2xl bg-slate-100 p-3 text-slate-700">
              <Workflow className="size-5" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-semibold text-slate-950">Jira</h2>
                <StatusBadge connected={jiraConnection !== null} />
              </div>
              <p className="mt-1 text-sm text-slate-500">
                Sync approved proposals into Jira as real issues.
              </p>
            </div>
          </div>

          {jiraConnection === null ? (
            <ConnectJiraButton slug={slug} />
          ) : (
            <DisconnectJiraButton slug={slug} />
          )}
        </div>

        {jiraConnection !== null && (
          <div className="mt-5 rounded-2xl border border-slate-200/80 bg-white/80 px-4 py-4">
            <p className="text-sm text-slate-700">
              Connected to <span className="font-semibold text-slate-900">{jiraConnection.baseUrl}</span>
              {jiraConnection.mock && (
                <span className="text-slate-500"> — mock adapter, no real Jira instance</span>
              )}
            </p>
            <p className="mt-1 text-xs text-slate-500">Status: {jiraConnection.status}</p>
          </div>
        )}

        {jiraConnection !== null && (
          <div className="mt-6 border-t border-slate-200/80 pt-6">
            <h3 className="text-sm font-semibold text-slate-900">Project mapping</h3>
            <div className="mt-4">
              <MapProjectForm
                slug={slug}
                projects={projects.map((project) => ({ id: project.id, name: project.name }))}
              />
            </div>

            {mappings.length > 0 && (
              <ul className="mt-4 space-y-3">
                {mappings.map((mapping) => (
                  <li
                    key={mapping.id}
                    className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white/80 px-4 py-4"
                  >
                    <span className="font-medium text-slate-800">
                      {projectsById.get(mapping.projectId)?.name ?? mapping.projectId}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                      {mapping.jiraProjectKey}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      <section className="shell-panel p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="rounded-2xl bg-slate-100 p-3 text-slate-700">
              <GitFork className="size-5" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-semibold text-slate-950">GitHub</h2>
                <StatusBadge connected={githubConnection !== null} />
              </div>
              <p className="mt-1 text-sm text-slate-500">
                Correlate pull requests with the Jira issues they reference.
              </p>
            </div>
          </div>

          {githubConnection === null ? (
            <ConnectGitHubButton slug={slug} />
          ) : (
            <DisconnectGitHubButton slug={slug} />
          )}
        </div>

        {githubConnection !== null && (
          <div className="mt-5 rounded-2xl border border-slate-200/80 bg-white/80 px-4 py-4">
            <p className="text-sm text-slate-700">
              Connected
              {githubConnection.mock && (
                <span className="text-slate-500"> — mock adapter, no real GitHub App</span>
              )}
            </p>
            <p className="mt-1 text-xs text-slate-500">Status: {githubConnection.status}</p>
          </div>
        )}

        {githubConnection !== null && (
          <div className="mt-6 border-t border-slate-200/80 pt-6">
            <h3 className="text-sm font-semibold text-slate-900">Repositories</h3>

            {trackedRepos.length === 0 && untrackedRepos.length === 0 ? (
              <p className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-slate-50/80 px-4 py-6 text-sm text-slate-600">
                No repositories available yet.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {trackedRepos.map((repo) => (
                  <div
                    key={repo.id}
                    className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white/80 px-4 py-4"
                  >
                    <span className="flex items-center gap-2 font-medium text-slate-800">
                      <GitBranch className="size-4 text-slate-400" />
                      {repo.fullName}
                    </span>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                      Tracked
                    </span>
                  </div>
                ))}

                {untrackedRepos.map((repo) => (
                  <div
                    key={repo.id}
                    className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white/80 px-4 py-4"
                  >
                    <span className="flex items-center gap-2 font-medium text-slate-800">
                      <GitBranch className="size-4 text-slate-400" />
                      {repo.fullName}
                    </span>
                    <TrackRepositoryButton
                      slug={slug}
                      owner={repo.owner}
                      name={repo.name}
                      defaultBranch={repo.defaultBranch}
                      url={repo.url}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>
    </main>
  );
}
