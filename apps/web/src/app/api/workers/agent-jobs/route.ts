import { timingSafeEqual } from 'node:crypto';

import { CloudTasksOidcVerificationError, verifyCloudTasksOidcToken } from '@pulseos/events';
import { defaultAgentJobExecutors, runWorkerOnce } from '@pulseos/worker-event-processing';
import { authorizationError } from '@pulseos/shared';
import { NextResponse } from 'next/server';

import { withErrorHandling } from '@/server/api-error';
import { getServiceDeps } from '@/server/deps';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Cloud Tasks' push target for the durable agent-job runtime (§76,
 * Milestone 15). Precontext, like the GitHub webhook — no user session.
 *
 * Two auth paths, clearly separated (§82, Milestone 21):
 * - `CLOUD_TASKS_SERVICE_ACCOUNT_EMAIL` set (the same variable that
 *   makes `getQueueProvider` select the real `CloudTasksQueueProvider`,
 *   §55/§76) requires a real Google-signed OIDC token, verified against
 *   Google's own public keys — issuer, audience, signature, expiry, and
 *   the token's own service-account identity. Real code, unverified
 *   live — no GCP credentials exist in this environment to test a real
 *   push against.
 * - Unset (this environment, and any local-development run) falls back
 *   to the original shared-secret `timingSafeEqual` bearer check — a
 *   distinct code path, not a weaker default silently applied in
 *   production, since production is exactly what sets the variable
 *   above.
 *
 * One job per call, by design — Cloud Tasks retries a failed push on its
 * own schedule, so this never needs an internal retry loop; `runWorkerOnce`
 * either finds one eligible job and returns it, or returns `null`.
 */
export const POST = withErrorHandling(async (request: Request) => {
  const serviceAccountEmail = process.env['CLOUD_TASKS_SERVICE_ACCOUNT_EMAIL'];

  if (serviceAccountEmail !== undefined && serviceAccountEmail.length > 0) {
    const workerUrl = process.env['CLOUD_TASKS_WORKER_URL'];
    if (workerUrl === undefined || workerUrl.length === 0) {
      throw authorizationError('Worker OIDC audience is not configured', {
        code: 'agent_job.worker_audience_not_configured',
      });
    }

    const idToken = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';

    try {
      await verifyCloudTasksOidcToken({
        idToken,
        audience: workerUrl,
        expectedServiceAccountEmail: serviceAccountEmail,
      });
    } catch (cause) {
      if (cause instanceof CloudTasksOidcVerificationError) {
        throw authorizationError('Invalid worker OIDC token', {
          code: 'agent_job.worker_oidc_invalid',
          cause,
        });
      }
      throw cause;
    }
  } else {
    const secret = process.env['CLOUD_TASKS_WORKER_SECRET'];
    const provided = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';

    if (secret === undefined || secret.length === 0) {
      throw authorizationError('Worker webhook secret is not configured', {
        code: 'agent_job.worker_secret_not_configured',
      });
    }

    const secretBuffer = Buffer.from(secret);
    const providedBuffer = Buffer.from(provided);
    const isValid =
      secretBuffer.length === providedBuffer.length && timingSafeEqual(secretBuffer, providedBuffer);

    if (!isValid) {
      throw authorizationError('Invalid worker webhook credentials', {
        code: 'agent_job.worker_secret_invalid',
      });
    }
  }

  const deps = getServiceDeps();
  const job = await runWorkerOnce(deps, defaultAgentJobExecutors(), 'cloud-run-worker');

  return NextResponse.json({ ran: job !== null, job });
});
