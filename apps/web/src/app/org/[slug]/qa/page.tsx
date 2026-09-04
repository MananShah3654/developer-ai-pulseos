import { listCodingRunsForWorkItem, listProjects, listRequirementsForProject, listWorkItems } from '@pulseos/application';
import { can } from '@pulseos/auth';
import { allowedTransitionsFrom } from '@pulseos/domain';

import { getServiceDeps } from '@/server/deps';
import { requireTenantContext } from '@/server/request-context';

import { QaWorkspace } from './qa-workspace';

export const dynamic = 'force-dynamic';

const QA_STATUSES = ['READY_FOR_QA', 'TESTING', 'FAILED', 'DONE'] as const;

/**
 * QA workspace (§35, Milestone 11).
 *
 * "Retest" and "Ready to Test" share one status, `READY_FOR_QA` — they're
 * split client-side on `failedTestCount`, the same distinction
 * `markWorkItemTestFailed` maintains for exactly this reason. "Release
 * Ready" is `DONE`: the transition table only reaches `DONE` from `TESTING`,
 * so every `DONE` item passed QA to get there.
 */
export default async function QaWorkspacePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { ctx } = await requireTenantContext(slug);
  const deps = getServiceDeps();

  const [items, projects] = await Promise.all([
    listWorkItems(deps, ctx, { statuses: [...QA_STATUSES] }),
    can(ctx, 'project.read') ? listProjects(deps, ctx) : Promise.resolve([]),
  ]);
  const projectNameById = new Map(projects.map((project) => [project.id, project.name]));

  const projectIds = [...new Set(items.map((item) => item.projectId))];
  const requirementsByProject = can(ctx, 'requirement.read')
    ? Object.fromEntries(
        await Promise.all(
          projectIds.map(async (projectId) => [
            projectId,
            (await listRequirementsForProject(deps, ctx, projectId)).map((requirement) => ({
              id: requirement.id,
              title: requirement.title,
              description: requirement.description,
              acceptanceCriteria: requirement.acceptanceCriteria,
              evidence: requirement.evidence,
              updatedAt: requirement.updatedAt.toISOString(),
            })),
          ]),
        ),
      )
    : {};

  // "Current agent activity" and "expected completion proof" for a task
  // an AI employee is working (§80, Milestone 19) — a real coding run's
  // live status, not just the final PR link `externalLinks` already
  // shows once one exists.
  const codingRunsByWorkItem = can(ctx, 'agent.read')
    ? Object.fromEntries(
        await Promise.all(
          items.map(async (item) => [
            item.id,
            (await listCodingRunsForWorkItem(deps, ctx, item.id)).map((run) => ({
              id: run.id,
              status: run.status,
              pullRequestUrl: run.pullRequestUrl,
              updatedAt: run.updatedAt.toISOString(),
            })),
          ]),
        ),
      )
    : {};

  return (
    <QaWorkspace
      slug={slug}
      canReportBug={can(ctx, 'work.create')}
      canSuggestTests={can(ctx, 'ai.query')}
      canChangeStatus={can(ctx, 'work.change_status')}
      requirementsByProject={requirementsByProject}
      codingRunsByWorkItem={codingRunsByWorkItem}
      items={items.map((item) => ({
        id: item.id,
        title: item.title,
        description: item.description,
        status: item.status,
        priority: item.priority,
        projectId: item.projectId,
        projectName: projectNameById.get(item.projectId) ?? item.projectId,
        failedTestCount: item.failedTestCount,
        externalLinks: item.externalLinks,
        allowedTransitions: [...allowedTransitionsFrom(item.status)],
      }))}
    />
  );
}
