import { transitionAgentDefinitionStatus } from '@pulseos/application';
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
  params: Promise<{ slug: string; agentId: string }>;
}

/**
 * Moves an `AgentDefinition` through its lifecycle (§74) — a move to
 * `ACTIVE` runs the full activation validation (skills exist, permissions
 * within the actor's own, connectors connected, budget sane) before the
 * transition is allowed; every other move is checked only against the
 * fixed transition table.
 */
export const POST = withErrorHandling(async (request: Request, { params }: RouteParams) => {
  const { slug, agentId } = await params;
  const { ctx } = await requireTenantContext(slug);
  await enforceRateLimit(ctx, 'WRITE');

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const status = body?.['status'];

  if (typeof status !== 'string' || !isAgentStatus(status)) {
    throw validationError(`Invalid status: ${JSON.stringify(status)}`, {
      code: 'agent_definition.status_invalid',
      userMessage: 'Choose a valid status.',
    });
  }

  const updated = await transitionAgentDefinitionStatus(getServiceDeps(), ctx, agentId, status);

  return NextResponse.json(updated);
});
