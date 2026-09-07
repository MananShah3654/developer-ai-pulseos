import { CloudTasksClient } from '@google-cloud/tasks';

import type { EnqueueJobInput, QueueProvider } from './queue-provider';

export interface CloudTasksQueueProviderConfig {
  readonly projectId: string;
  readonly location: string;
  readonly queue: string;
  /** e.g. `https://pulseos-web-xyz.run.app/api/workers/agent-jobs` — the push target Cloud Tasks calls when a job is due. */
  readonly workerUrl: string;
  /** The service account Cloud Tasks signs its push request as — the worker route verifies the resulting OIDC token. */
  readonly serviceAccountEmail: string;
}

/**
 * Real code, unverified live — no GCP credentials are configured in this
 * environment, the same caveat every other real adapter here carries
 * (`JiraCloudService`, `GitHubAppService`, `GcsObjectStorage`, §53).
 * Creates one Cloud Task that HTTP-POSTs the job id to the worker webhook
 * once `scheduledAt` arrives — Cloud Run scale-to-zero over an always-on
 * worker fleet, per §55's cost-control preference.
 */
export class CloudTasksQueueProvider implements QueueProvider {
  readonly name = 'cloud-tasks';
  private readonly client = new CloudTasksClient();

  constructor(private readonly config: CloudTasksQueueProviderConfig) {}

  async enqueue(input: EnqueueJobInput): Promise<void> {
    const parent = this.client.queuePath(this.config.projectId, this.config.location, this.config.queue);
    // Deterministic, derived from the job id (§82, Milestone 21) — a
    // retried enqueue call for the same job (the caller's own retry, or
    // a redelivered approval-resume) names the same task, so Cloud
    // Tasks itself rejects the duplicate rather than creating a second
    // push.
    const name = this.client.taskPath(
      this.config.projectId,
      this.config.location,
      this.config.queue,
      `agentJob-${input.jobId}`,
    );

    try {
      await this.client.createTask({
        parent,
        task: {
          name,
          httpRequest: {
            httpMethod: 'POST',
            url: this.config.workerUrl,
            headers: { 'content-type': 'application/json' },
            body: Buffer.from(
              JSON.stringify({ jobId: input.jobId, organizationId: input.organizationId }),
            ).toString('base64'),
            oidcToken: { serviceAccountEmail: this.config.serviceAccountEmail },
          },
          scheduleTime: { seconds: Math.floor(input.scheduledAt.getTime() / 1000) },
        },
      });
    } catch (error) {
      // ALREADY_EXISTS (gRPC code 6) means a prior call already created
      // this exact task — idempotent delivery, not a failure.
      const code = (error as { code?: number }).code;
      if (code !== 6) throw error;
    }
  }
}
