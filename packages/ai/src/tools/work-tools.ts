import {
  getProject,
  getWorkItem,
  listProjects,
  listWorkItems,
  traverseWorkGraph,
  type GraphNeighbor,
  type WorkGraphServiceDeps,
  type WorkServiceDeps,
} from '@pulseos/application';
import {
  computeTeamWorkload,
  type Project,
  summarizeProjectRisk,
  type TeamWorkloadEntry,
  type TenantContext,
  type WorkItem,
} from '@pulseos/domain';

import { defineTool, type ToolDefinition } from './types';

/**
 * The Milestone 5 read-only tool set — exactly the §21 subset the milestone
 * names: project.list, project.get, work.list, work.get, work.search,
 * team.getWorkload, risk.list. (`work.createProposal` lives in
 * `proposal-tools.ts` — it needs the model provider, these don't.)
 *
 * Every tool wraps an already-`authorize()`-gated `@pulseos/application`
 * service call, so "every tool call is authorized against TenantContext
 * before execution" (Milestone 5's security note) holds structurally: there
 * is no second authorization path to keep in sync with the first.
 */
export function createWorkTools(
  deps: WorkServiceDeps,
  ctx: TenantContext,
  graphDeps?: Pick<WorkGraphServiceDeps, 'workGraph'>,
) {
  const projectList: ToolDefinition<Record<string, never>, readonly Project[]> = defineTool({
    name: 'project.list',
    actionType: 'project.list',
    description: "List the organization's projects.",
    run: async () => listProjects(deps, ctx),
  });

  const projectGet: ToolDefinition<{ projectId: string }, Project> = defineTool({
    name: 'project.get',
    actionType: 'project.get',
    description: 'Get one project by id.',
    run: async ({ projectId }) => getProject(deps, ctx, projectId),
  });

  const workList: ToolDefinition<{ projectId?: string; assigneeId?: string }, readonly WorkItem[]> =
    defineTool({
      name: 'work.list',
      actionType: 'work.list',
      description: 'List work items, optionally filtered by project or assignee.',
      run: async (filter) => listWorkItems(deps, ctx, filter),
    });

  const workGet: ToolDefinition<{ workItemId: string }, WorkItem> = defineTool({
    name: 'work.get',
    actionType: 'work.get',
    description: 'Get one work item by id.',
    run: async ({ workItemId }) => getWorkItem(deps, ctx, workItemId),
  });

  const workSearch: ToolDefinition<{ text: string }, readonly WorkItem[]> = defineTool({
    name: 'work.search',
    actionType: 'work.search',
    description:
      'Deterministic keyword search over work item titles and descriptions (§27) — no vector DB.',
    run: async ({ text }) => {
      const needle = text.trim().toLowerCase();
      if (needle.length === 0) return [];

      const items = await listWorkItems(deps, ctx);

      return items.filter(
        (item) =>
          item.title.toLowerCase().includes(needle) ||
          (item.description ?? '').toLowerCase().includes(needle),
      );
    },
  });

  const teamGetWorkload: ToolDefinition<
    Record<string, never>,
    readonly TeamWorkloadEntry[]
  > = defineTool({
    name: 'team.getWorkload',
    actionType: 'team.getWorkload',
    description:
      'Active items, blockers, and overdue counts per assignee (§42) — no activity tracking.',
    run: async () => {
      const items = await listWorkItems(deps, ctx);
      return computeTeamWorkload(items, deps.clock.now());
    },
  });

  const riskList: ToolDefinition<
    Record<string, never>,
    ReturnType<typeof summarizeProjectRisk>[]
  > = defineTool({
    name: 'risk.list',
    actionType: 'risk.list',
    description: 'Deterministic per-project risk (§40) — due date, status, and blocker age, no AI.',
    run: async () => {
      const [projects, items] = await Promise.all([
        listProjects(deps, ctx),
        listWorkItems(deps, ctx),
      ]);
      const now = deps.clock.now();

      return projects.map((project) => summarizeProjectRisk(project.id, items, now));
    },
  });

  // Registered whenever the caller has a work graph (§78, Milestone 17) —
  // same status as workGet/workSearch above: available to the tool
  // framework, not yet part of askAi's own fixed OBSERVE/UNDERSTAND
  // sequence (which stays the same four org-wide tools it always called;
  // a per-work-item question is a different shape of question than the
  // org-wide Q&A this orchestrator answers today).
  const workGetGraphContext: ToolDefinition<
    { workItemId: string },
    readonly GraphNeighbor[]
  > | null =
    graphDeps === undefined
      ? null
      : defineTool({
          name: 'work.getGraphContext',
          actionType: 'work.get',
          description:
            "A work item's provenance-graph neighborhood — decision, requirement, assignee, PR/coding run, QA evidence, outcome — each edge carrying its own provenance and confidence (§78).",
          run: async ({ workItemId }) =>
            traverseWorkGraph({ workGraph: graphDeps.workGraph, clock: deps.clock }, ctx, {
              nodeType: 'WORK_ITEM',
              nodeId: workItemId,
            }),
        });

  return {
    projectList,
    projectGet,
    workList,
    workGet,
    workSearch,
    teamGetWorkload,
    riskList,
    workGetGraphContext,
  };
}
