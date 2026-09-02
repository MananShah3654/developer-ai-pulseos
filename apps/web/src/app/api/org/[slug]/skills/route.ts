import { createSkillDefinitionForContext, listSkillDefinitions } from '@pulseos/application';
import { isSkillApprovalPolicy, isSkillRiskCategory } from '@pulseos/domain';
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

export const GET = withErrorHandling(async (_request: Request, { params }: RouteParams) => {
  const { slug } = await params;
  const { ctx } = await requireTenantContext(slug);

  const skills = await listSkillDefinitions(getServiceDeps(), ctx);

  return NextResponse.json({ skillDefinitions: skills });
});

export const POST = withErrorHandling(async (request: Request, { params }: RouteParams) => {
  const { slug } = await params;
  const { ctx } = await requireTenantContext(slug);
  await enforceRateLimit(ctx, 'WRITE');

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const name = body?.['name'];
  const riskCategory = body?.['riskCategory'];
  const approvalPolicy = body?.['approvalPolicy'];

  if (typeof name !== 'string') {
    throw validationError('Request body must contain a name string', {
      code: 'skill_definition.name_missing',
      userMessage: 'Enter a name for this skill.',
    });
  }

  if (!isSkillRiskCategory(riskCategory)) {
    throw validationError(`Invalid riskCategory: ${JSON.stringify(riskCategory)}`, {
      code: 'skill_definition.risk_category_invalid',
      userMessage: 'Choose a valid risk category.',
    });
  }

  if (!isSkillApprovalPolicy(approvalPolicy)) {
    throw validationError(`Invalid approvalPolicy: ${JSON.stringify(approvalPolicy)}`, {
      code: 'skill_definition.approval_policy_invalid',
      userMessage: 'Choose a valid approval policy.',
    });
  }

  const skill = await createSkillDefinitionForContext(getServiceDeps(), ctx, {
    name,
    actionType: typeof body?.['actionType'] === 'string' ? (body['actionType'] as string) : null,
    description: typeof body?.['description'] === 'string' ? (body['description'] as string) : undefined,
    requiredConnectors: Array.isArray(body?.['requiredConnectors'])
      ? (body['requiredConnectors'] as ('JIRA' | 'GITHUB')[])
      : undefined,
    riskCategory,
    approvalPolicy,
    costEstimate: typeof body?.['costEstimate'] === 'string' ? (body['costEstimate'] as string) : null,
  });

  return NextResponse.json(skill, { status: 201 });
});
