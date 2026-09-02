import {
  getAgentDefinition,
  updateAgentDefinitionForContext,
} from '@pulseos/application';
import { validationError } from '@pulseos/shared';
import { NextResponse } from 'next/server';

import { withErrorHandling } from '@/server/api-error';
import { getServiceDeps } from '@/server/deps';
import { enforceRateLimit } from '@/server/rate-limit';
import { requireTenantContext } from '@/server/request-context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteParams {
  params: Promise<{ slug: string; agentId: string }>;
}

export const GET = withErrorHandling(async (_request: Request, { params }: RouteParams) => {
  const { slug, agentId } = await params;
  const { ctx } = await requireTenantContext(slug);

  const definition = await getAgentDefinition(getServiceDeps(), ctx, agentId);

  return NextResponse.json(definition);
});

/**
 * Edits a `DRAFT`/`TESTING` definition — bumps its version. Only one field
 * group at a time is not enforced here (unlike work items' status/priority/
 * assignee split) because every field on an `AgentDefinition` is the same
 * kind of configuration change, not a separately-permissioned action.
 */
export const PATCH = withErrorHandling(async (request: Request, { params }: RouteParams) => {
  const { slug, agentId } = await params;
  const { ctx } = await requireTenantContext(slug);
  await enforceRateLimit(ctx, 'WRITE');

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (body === null) {
    throw validationError('Request body must be a JSON object', { code: 'agent_definition.body_invalid' });
  }

  const updated = await updateAgentDefinitionForContext(getServiceDeps(), ctx, agentId, {
    name: typeof body['name'] === 'string' ? body['name'] : undefined,
    instructions: typeof body['instructions'] === 'string' ? body['instructions'] : undefined,
    skillIds: Array.isArray(body['skillIds']) ? (body['skillIds'] as string[]) : undefined,
    permissions: Array.isArray(body['permissions']) ? (body['permissions'] as string[]) : undefined,
    requiredConnectors: Array.isArray(body['requiredConnectors'])
      ? (body['requiredConnectors'] as ('JIRA' | 'GITHUB')[])
      : undefined,
    knowledgeScope:
      body['knowledgeScope'] !== undefined && body['knowledgeScope'] !== null
        ? (body['knowledgeScope'] as { projectIds: string[] })
        : undefined,
    budget:
      body['budget'] !== undefined && body['budget'] !== null
        ? (body['budget'] as { maxRequestsPerDay: number | null; maxCostUsdPerMonth: number | null })
        : undefined,
    managerId:
      body['managerId'] === undefined ? undefined : (body['managerId'] as string | null),
  });

  return NextResponse.json(updated);
});
