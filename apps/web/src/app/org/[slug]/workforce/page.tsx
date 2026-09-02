import { AGENT_ROLE_TEMPLATES, listAgentDefinitions, listSkillDefinitions } from '@pulseos/application';
import { can, permissionsForRoles } from '@pulseos/auth';
import { allowedAgentTransitionsFrom } from '@pulseos/domain';

import { getServiceDeps } from '@/server/deps';
import { requireTenantContext } from '@/server/request-context';

import { WorkforceWorkspace } from './workforce-workspace';

export const dynamic = 'force-dynamic';

/**
 * AI Workforce — minimal admin configuration view (§74, Milestone 13).
 *
 * "Sufficient to create and inspect definitions" per the milestone's own
 * scope note — the complete workforce UX (Hire flow, AI COO view, run
 * monitoring, Universal Work Inbox) is Milestone 19.
 */
export default async function WorkforcePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { ctx } = await requireTenantContext(slug);
  const deps = getServiceDeps();

  const [agentDefinitions, skillDefinitions] = await Promise.all([
    listAgentDefinitions(deps, ctx),
    listSkillDefinitions(deps, ctx),
  ]);

  return (
    <WorkforceWorkspace
      slug={slug}
      canManage={can(ctx, 'agent.manage')}
      assignablePermissions={[...permissionsForRoles(ctx.roles)].sort()}
      roleTemplates={AGENT_ROLE_TEMPLATES.map((template) => ({
        key: template.key,
        name: template.name,
        description: template.description,
        instructions: template.instructions,
        suggestedPermissions: template.suggestedPermissions,
        suggestedSkills: template.suggestedSkills,
      }))}
      skillDefinitions={skillDefinitions.map((skill) => ({
        id: skill.id,
        name: skill.name,
        actionType: skill.actionType,
        description: skill.description,
        requiredConnectors: skill.requiredConnectors,
        riskCategory: skill.riskCategory,
        approvalPolicy: skill.approvalPolicy,
        evaluationStatus: skill.evaluationStatus,
      }))}
      agentDefinitions={agentDefinitions.map((definition) => ({
        id: definition.id,
        name: definition.name,
        roleTemplate: definition.roleTemplate,
        version: definition.version,
        status: definition.status,
        instructions: definition.instructions,
        skillIds: definition.skillIds,
        permissions: definition.permissions,
        requiredConnectors: definition.requiredConnectors,
        budget: definition.budget,
        managerId: definition.managerId,
        allowedTransitions: [...allowedAgentTransitionsFrom(definition.status)],
      }))}
    />
  );
}
