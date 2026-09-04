import { processGitHubWebhookEvent } from '@pulseos/application';
import { verifyGitHubWebhookSignature } from '@pulseos/integrations-github';
import { authorizationError, validationError } from '@pulseos/shared';
import { NextResponse } from 'next/server';

import { withErrorHandling } from '@/server/api-error';
import { getServiceDeps } from '@/server/deps';
import { enforceRateLimitByKey } from '@/server/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface GitHubWebhookPayload {
  readonly repository?: { readonly full_name?: string };
}

/**
 * GitHub's webhook delivery target (§28, §52).
 *
 * Signature verification happens against the *raw* request body — `.text()`
 * gives the untouched bytes GitHub signed, which is why this reads the body
 * as text before doing anything else rather than calling `.json()` first
 * (re-serializing a parsed object would produce different bytes and always
 * fail verification).
 *
 * Unrecognized or unconnected repositories return 200 with `ignored: true`
 * rather than an error — GitHub retries on non-2xx, and an event about a
 * repo this app doesn't track is not a failure.
 */
export const POST = withErrorHandling(async (request: Request) => {
  const rawBody = await request.text();
  const signatureHeader = request.headers.get('x-hub-signature-256');
  const deliveryId = request.headers.get('x-github-delivery');
  const eventType = request.headers.get('x-github-event');

  if (deliveryId === null || eventType === null) {
    throw validationError('Missing required GitHub webhook headers', {
      code: 'github.webhook_headers_missing',
    });
  }

  const secret = process.env['GITHUB_WEBHOOK_SECRET'];

  if (secret === undefined || secret.length === 0) {
    throw authorizationError('GitHub webhook secret is not configured', {
      code: 'github.webhook_not_configured',
    });
  }

  if (!verifyGitHubWebhookSignature(rawBody, signatureHeader, secret)) {
    throw authorizationError('Invalid GitHub webhook signature', {
      code: 'github.webhook_signature_invalid',
    });
  }

  const payload = JSON.parse(rawBody) as GitHubWebhookPayload;
  const repositoryFullName = payload.repository?.full_name;

  if (repositoryFullName === undefined) {
    return NextResponse.json({ ignored: true, reason: 'no repository in payload' });
  }

  // After signature verification, so a forged/unsigned request can't burn
  // a legitimate repository's rate-limit bucket (§81).
  await enforceRateLimitByKey(repositoryFullName, 'WEBHOOK');

  const deps = getServiceDeps();
  const repository = await deps.github.repositories.findByFullName(repositoryFullName);

  if (repository === null) {
    return NextResponse.json({ ignored: true, reason: 'repository is not connected' });
  }

  const result = await processGitHubWebhookEvent(
    { work: deps, github: deps.github, events: deps.events, clock: deps.clock, ids: deps.ids },
    repository,
    { deliveryId, eventType, repositoryFullName, payload },
  );

  return NextResponse.json({
    result: result.result,
    linkedWorkItemIds: result.linkedWorkItemIds,
    firstDelivery: result.firstDelivery,
  });
});
