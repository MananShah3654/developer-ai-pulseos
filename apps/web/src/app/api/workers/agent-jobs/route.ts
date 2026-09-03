import { timingSafeEqual } from 'node:crypto';

import { defaultAgentJobExecutors, runWorkerOnce } from '@pulseos/worker-event-processing';
import { authorizationError } from '@pulseos/shared';
import { NextResponse } from 'next/server';

import { withErrorHandling } from '@/server/api-error';
import { getServiceDeps } from '@/server/deps';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Cloud Tasks' push target for the durable agent-job runtime (§76,
 * Milestone 15). Precontext, like the GitHub webhook — no user session,
 * its own auth mechanism: a shared-secret bearer token rather than full
 * OIDC audience/issuer verification (`CloudTasksQueueProvider` signs the
 * push as a configured service account, which a real deployment could
 * verify more strongly against Google's public keys — a real, honest
 * follow-up, not implemented here to keep this milestone's scope to the
 * runtime itself).
 *
 * One job per call, by design — Cloud Tasks retries a failed push on its
 * own schedule, so this never needs an internal retry loop; `runWorkerOnce`
 * either finds one eligible job and returns it, or returns `null`.
 */
export const POST = withErrorHandling(async (request: Request) => {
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

  const deps = getServiceDeps();
  const job = await runWorkerOnce(deps, defaultAgentJobExecutors(), 'cloud-run-worker');

  return NextResponse.json({ ran: job !== null, job });
});
