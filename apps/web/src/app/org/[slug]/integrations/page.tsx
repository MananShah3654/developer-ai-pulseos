import {
  getGitHubConnection,
  getJiraConnection,
  listJiraProjectMappings,
  listProjects,
  listTrackedGitHubRepositories,
} from '@pulseos/application';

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
    <main className="flex flex-col gap-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Integrations</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Connect Jira to let approved AI proposals create and update real issues. Connect GitHub to
          correlate pull requests with the Jira issues they reference.
        </p>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">Jira</h2>

        {jiraConnection === null ? (
          <ConnectJiraButton slug={slug} />
        ) : (
          <div className="flex items-start justify-between gap-4 rounded-md border px-4 py-3 text-sm">
            <div>
              <p>
                Connected to <span className="font-medium">{jiraConnection.baseUrl}</span>
                {jiraConnection.mock && (
                  <span className="text-muted-foreground">
                    {' '}
                    — mock adapter, no real Jira instance
                  </span>
                )}
              </p>
              <p className="text-muted-foreground mt-1 text-xs">Status: {jiraConnection.status}</p>
            </div>
            <DisconnectJiraButton slug={slug} />
          </div>
        )}
      </section>

      {jiraConnection !== null && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-medium">Project mapping</h2>

          <MapProjectForm
            slug={slug}
            projects={projects.map((project) => ({ id: project.id, name: project.name }))}
          />

          {mappings.length > 0 && (
            <ul className="divide-y rounded-md border text-sm">
              {mappings.map((mapping) => (
                <li key={mapping.id} className="flex items-center justify-between px-4 py-2">
                  <span>{projectsById.get(mapping.projectId)?.name ?? mapping.projectId}</span>
                  <span className="text-muted-foreground">{mapping.jiraProjectKey}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">GitHub</h2>

        {githubConnection === null ? (
          <ConnectGitHubButton slug={slug} />
        ) : (
          <div className="flex items-start justify-between gap-4 rounded-md border px-4 py-3 text-sm">
            <div>
              <p>
                Connected
                {githubConnection.mock && (
                  <span className="text-muted-foreground"> — mock adapter, no real GitHub App</span>
                )}
              </p>
              <p className="text-muted-foreground mt-1 text-xs">Status: {githubConnection.status}</p>
            </div>
            <DisconnectGitHubButton slug={slug} />
          </div>
        )}
      </section>

      {githubConnection !== null && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-medium">Repositories</h2>

          {trackedRepos.length > 0 && (
            <ul className="divide-y rounded-md border text-sm">
              {trackedRepos.map((repo) => (
                <li key={repo.id} className="flex items-center justify-between px-4 py-2">
                  <span>{repo.fullName}</span>
                  <span className="text-muted-foreground text-xs">tracked</span>
                </li>
              ))}
            </ul>
          )}

          {untrackedRepos.length > 0 && (
            <ul className="divide-y rounded-md border text-sm">
              {untrackedRepos.map((repo) => (
                <li key={repo.id} className="flex items-center justify-between px-4 py-2">
                  <span>{repo.fullName}</span>
                  <TrackRepositoryButton
                    slug={slug}
                    owner={repo.owner}
                    name={repo.name}
                    defaultBranch={repo.defaultBranch}
                    url={repo.url}
                  />
                </li>
              ))}
            </ul>
          )}

          {trackedRepos.length === 0 && untrackedRepos.length === 0 && (
            <p className="text-muted-foreground text-sm">No repositories available yet.</p>
          )}
        </section>
      )}
    </main>
  );
}
