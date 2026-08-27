import type {
  Project,
  ProjectRiskSummary,
  TeamWorkloadEntry,
  TenantContext,
  WorkItem,
} from '@pulseos/domain';
import { isTerminal } from '@pulseos/domain';

/**
 * Layered context retrieval (§56) — never the whole organization dumped into
 * a prompt. Pure and synchronous: all the I/O already happened (through the
 * tool calls the orchestrator records), this only assembles what was
 * retrieved into grounding facts, each carrying its source so provenance
 * survives into the final answer.
 *
 * Layers actually populated for Milestone 5's org-wide Q&A: (1) role, (4)
 * relevant recent work (risk + blockers + workload). Layer (2) — a specific
 * current project/task — stays org-wide for now: narrowing to "the project
 * the user means" needs either a project-scoped chat entry point or real
 * intent extraction, neither of which exists yet. Layer (3) evidence links
 * and layer (5) external provider data are empty because nothing in a
 * generic question calls for them yet.
 */

export type ContextSourceType = 'ROLE' | 'PROJECT' | 'WORK_ITEM' | 'WORKLOAD';

export interface ContextFact {
  readonly fact: string;
  readonly sourceType: ContextSourceType;
  readonly sourceId: string;
}

export interface OrchestratorContext {
  readonly facts: readonly ContextFact[];
}

export interface BuildContextInput {
  readonly ctx: TenantContext;
  readonly projects: readonly Project[];
  readonly items: readonly WorkItem[];
  readonly projectRisks: readonly ProjectRiskSummary[];
  readonly workload: readonly TeamWorkloadEntry[];
}

export function buildContext(input: BuildContextInput): OrchestratorContext {
  const facts: ContextFact[] = [];

  facts.push({
    fact: `The current user holds role(s): ${input.ctx.roles.join(', ')}.`,
    sourceType: 'ROLE',
    sourceId: input.ctx.userId,
  });

  const projectsById = new Map(input.projects.map((project) => [project.id, project]));

  for (const risk of input.projectRisks) {
    if (risk.level === 'ON_TRACK') continue;

    const project = projectsById.get(risk.projectId);
    const name = project?.name ?? risk.projectId;
    const reasons =
      risk.topReasons.length > 0 ? risk.topReasons.join('; ') : 'no specific reason recorded';

    facts.push({
      fact: `Project "${name}" is ${risk.level}: ${reasons}.`,
      sourceType: 'PROJECT',
      sourceId: risk.projectId,
    });
  }

  const blocked = input.items.filter(
    (item) => !isTerminal(item.status) && item.status === 'BLOCKED',
  );

  for (const item of blocked) {
    facts.push({
      fact: `"${item.title}" is BLOCKED (priority ${item.priority}).`,
      sourceType: 'WORK_ITEM',
      sourceId: item.id,
    });
  }

  for (const entry of input.workload.filter((entry) => entry.overloaded)) {
    facts.push({
      fact: `User ${entry.userId} is overloaded: ${entry.activeItems} active item(s), ${entry.blockedItems} blocked, ${entry.overdueItems} overdue.`,
      sourceType: 'WORKLOAD',
      sourceId: entry.userId,
    });
  }

  const open = input.items.filter((item) => !isTerminal(item.status));

  facts.push({
    fact: `Overall: ${open.length} open work item(s) across ${input.projects.length} project(s).`,
    sourceType: 'WORKLOAD',
    sourceId: input.ctx.organizationId,
  });

  return { facts };
}
