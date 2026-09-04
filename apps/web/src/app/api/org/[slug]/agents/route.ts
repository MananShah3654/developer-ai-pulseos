import { createAgentDefinitionForContext, listAgentDefinitions } from '@pulseos/application';
import { isAgentStatus } from '@pulseos/domain';
import { validationError } from '@pulseos/shared';
import { NextResponse } from 'next/server';

import { withErrorHandling } from '@/server/api-error';
import { getServiceDeps } from '@/server/deps';
import { enforceRateLimit } from '@/server/rate-limit';
import { requireTenantContext } from '@/server/request-context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteParams {
  params: Promise<{ slug: string }>;
}

/** AI employee definitions (§74, Milestone 13) — `agent.read`-gated. */
export const GET = withErrorHandling(async (request: Request, { params }: RouteParams) => {
  const { slug } = await params;
  const { ctx } = await requireTenantContext(slug);

  const url = new URL(request.url);
  const status = url.searchParams.get('status');

  if (status !== null && !isAgentStatus(status)) {
    throw validationError(`Invalid status: ${JSON.stringify(status)}`, {
      code: 'agent_definition.status_invalid',
    });
  }

  const definitions = await listAgentDefinitions(getServiceDeps(), ctx, status ?? undefined);

  return NextResponse.json({ agentDefinitions: definitions });
});

/** Creates a new `AgentDefinition` in `DRAFT` — `agent.manage`-gated. */
export const POST = withErrorHandling(async (request: Request, { params }: RouteParams) => {
  const { slug } = await params;
  const { ctx } = await requireTenantContext(slug);
  await enforceRateLimit(ctx, 'WRITE');

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const name = body?.['name'];

  if (typeof name !== 'string') {
    throw validationError('Request body must contain a name string', {
      code: 'agent_definition.name_missing',
      userMessage: 'Enter a name for this AI employee.',
    });
  }

  const rawBudget = body?.['budget'] as Record<string, unknown> | undefined;
  const maxRequestsPerDay =
    typeof rawBudget?.['maxRequestsPerDay'] === 'number' ? rawBudget['maxRequestsPerDay'] : null;
  const maxCostUsdPerMonth =
    typeof rawBudget?.['maxCostUsdPerMonth'] === 'number' ? rawBudget['maxCostUsdPerMonth'] : null;

  const definition = await createAgentDefinitionForContext(getServiceDeps(), ctx, {
    name,
    roleTemplate: typeof body?.['roleTemplate'] === 'string' ? (body['roleTemplate'] as string) : null,
    instructions: typeof body?.['instructions'] === 'string' ? (body['instructions'] as string) : undefined,
    permissions: Array.isArray(body?.['permissions']) ? (body['permissions'] as string[]) : undefined,
    modelProvider: typeof body?.['modelProvider'] === 'string' ? (body['modelProvider'] as string) : undefined,
    budget: rawBudget === undefined ? undefined : { maxRequestsPerDay, maxCostUsdPerMonth },
  });

  return NextResponse.json(definition, { status: 201 });
});
