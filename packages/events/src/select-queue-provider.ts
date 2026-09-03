import { CloudTasksQueueProvider } from './cloud-tasks-queue-provider';
import { InProcessQueueProvider } from './in-process-queue-provider';
import type { QueueProvider } from './queue-provider';

/**
 * Picks the real Cloud Tasks adapter or the in-process one — the same
 * "leave blank to run the labelled local adapter" pattern `.env.example`
 * already documents for every other real integration. All five Cloud
 * Tasks variables must be set for the real adapter to be selected; a
 * partial configuration falls back to in-process rather than half-working.
 */
export function getQueueProvider(env: NodeJS.ProcessEnv = process.env): QueueProvider {
  const projectId = env['GOOGLE_CLOUD_PROJECT'];
  const location = env['CLOUD_TASKS_LOCATION'];
  const queue = env['CLOUD_TASKS_QUEUE'];
  const workerUrl = env['CLOUD_TASKS_WORKER_URL'];
  const serviceAccountEmail = env['CLOUD_TASKS_SERVICE_ACCOUNT_EMAIL'];

  if (
    projectId === undefined ||
    location === undefined ||
    queue === undefined ||
    workerUrl === undefined ||
    serviceAccountEmail === undefined
  ) {
    return new InProcessQueueProvider();
  }

  return new CloudTasksQueueProvider({ projectId, location, queue, workerUrl, serviceAccountEmail });
}
