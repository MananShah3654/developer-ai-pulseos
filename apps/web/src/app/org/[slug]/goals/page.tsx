import { listAgentDefinitions, listEscalations, listGoals, listProjects, listTaskPlans } from '@pulseos/application';
import { can } from '@pulseos/auth';

import { getServiceDeps } from '@/server/deps';
import { requireTenantContext } from '@/server/request-context';

import { GoalsWorkspace } from './goals-workspace';

export const dynamic = 'force-dynamic';

/**
 * AI COO — goal planning and delegation (§75, Milestone 14).
 *
 * A light view, deliberately: the milestone's own scope is the planning
 * mechanics (entities, planner, matching, approval, verification), not a
 * UI line item — the full AI COO view is Milestone 19's job.
 */
export default async function GoalsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { ctx } = await requireTenantContext(slug);
  const deps = getServiceDeps();

  const [goals, escalations, projects, agentDefinitions] = await Promise.all([
    listGoals(deps, ctx),
    listEscalations(deps, ctx, 'OPEN'),
    can(ctx, 'project.read') ? listProjects(deps, ctx) : Promise.resolve([]),
    can(ctx, 'agent.read') ? listAgentDefinitions(deps, ctx) : Promise.resolve([]),
  ]);
  const agentNamesById = Object.fromEntries(agentDefinitions.map((agent) => [agent.id, agent.name]));

  const plansByGoal = Object.fromEntries(
    await Promise.all(
      goals.map(async (goal) => {
        const plans = await listTaskPlans(deps, ctx, goal.id);
        return [
          goal.id,
          plans.map((plan) => ({
            id: plan.id,
            version: plan.version,
            status: plan.status,
            assumptions: plan.assumptions,
            risks: plan.risks,
            estimatedCostUsd: plan.estimatedCostUsd,
            tasks: plan.tasks,
            humanEdits: plan.humanEdits,
          })),
        ] as const;
      }),
    ),
  );

  return (
    <GoalsWorkspace
      slug={slug}
      canManage={can(ctx, 'goal.manage')}
      projects={projects.map((project) => ({ id: project.id, name: project.name }))}
      goals={goals.map((goal) => ({
        id: goal.id,
        title: goal.title,
        desiredOutcome: goal.desiredOutcome,
        projectId: goal.projectId,
        status: goal.status,
        verificationCriteria: goal.verificationCriteria,
      }))}
      plansByGoal={plansByGoal}
      agentNamesById={agentNamesById}
      escalations={escalations.map((escalation) => ({
        id: escalation.id,
        goalId: escalation.goalId,
        reason: escalation.reason,
      }))}
    />
  );
}
