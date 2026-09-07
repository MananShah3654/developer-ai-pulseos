import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * MILESTONE 21 REQUIRED TESTS (§82): deterministic task naming and
 * idempotent-delivery (`ALREADY_EXISTS`) handling — the two real
 * behaviors added to `CloudTasksQueueProvider` this milestone. Mocks
 * `@google-cloud/tasks`'s `CloudTasksClient` (no GCP credentials exist
 * in this environment, §53) to test this module's own logic against
 * it, not the real Cloud Tasks API.
 */

const queuePath = vi.fn(
  (projectId: string, location: string, queue: string) => `projects/${projectId}/locations/${location}/queues/${queue}`,
);
const taskPath = vi.fn(
  (projectId: string, location: string, queue: string, taskId: string) =>
    `projects/${projectId}/locations/${location}/queues/${queue}/tasks/${taskId}`,
);
const createTask = vi.fn();

vi.mock('@google-cloud/tasks', () => ({
  CloudTasksClient: vi.fn().mockImplementation(function CloudTasksClient(this: {
    queuePath: typeof queuePath;
    taskPath: typeof taskPath;
    createTask: typeof createTask;
  }) {
    this.queuePath = queuePath;
    this.taskPath = taskPath;
    this.createTask = createTask;
  }),
}));

const { CloudTasksQueueProvider } = await import('../cloud-tasks-queue-provider');

const CONFIG = {
  projectId: 'my-project',
  location: 'us-central1',
  queue: 'agent-jobs',
  workerUrl: 'https://pulseos-web-xyz.run.app/api/workers/agent-jobs',
  serviceAccountEmail: 'cloud-tasks-invoker@my-project.iam.gserviceaccount.com',
};

describe('CloudTasksQueueProvider (Milestone 21)', () => {
  beforeEach(() => {
    createTask.mockReset();
    taskPath.mockClear();
  });

  it('names the task deterministically from the job id', async () => {
    createTask.mockResolvedValue({});
    const provider = new CloudTasksQueueProvider(CONFIG);

    await provider.enqueue({ jobId: 'job_123', organizationId: 'org_a', scheduledAt: new Date('2026-01-01T00:00:00.000Z') });

    expect(taskPath).toHaveBeenCalledWith(CONFIG.projectId, CONFIG.location, CONFIG.queue, 'agentJob-job_123');
    const call = createTask.mock.calls[0]?.[0] as { task: { name: string } };
    expect(call.task.name).toBe(
      `projects/${CONFIG.projectId}/locations/${CONFIG.location}/queues/${CONFIG.queue}/tasks/agentJob-job_123`,
    );
  });

  it('two enqueue calls for the same job id produce the same task name', async () => {
    createTask.mockResolvedValue({});
    const provider = new CloudTasksQueueProvider(CONFIG);
    const input = { jobId: 'job_456', organizationId: 'org_a', scheduledAt: new Date('2026-01-01T00:00:00.000Z') };

    await provider.enqueue(input);
    await provider.enqueue(input);

    const names = createTask.mock.calls.map((call) => (call[0] as { task: { name: string } }).task.name);
    expect(names[0]).toBe(names[1]);
  });

  it('treats ALREADY_EXISTS (gRPC code 6) as successful idempotent delivery, not a failure', async () => {
    const alreadyExists = Object.assign(new Error('6 ALREADY_EXISTS: Requested entity already exists'), { code: 6 });
    createTask.mockRejectedValue(alreadyExists);
    const provider = new CloudTasksQueueProvider(CONFIG);

    await expect(
      provider.enqueue({ jobId: 'job_789', organizationId: 'org_a', scheduledAt: new Date('2026-01-01T00:00:00.000Z') }),
    ).resolves.toBeUndefined();
  });

  it('still throws for a real failure that is not ALREADY_EXISTS', async () => {
    const permissionDenied = Object.assign(new Error('7 PERMISSION_DENIED'), { code: 7 });
    createTask.mockRejectedValue(permissionDenied);
    const provider = new CloudTasksQueueProvider(CONFIG);

    await expect(
      provider.enqueue({ jobId: 'job_999', organizationId: 'org_a', scheduledAt: new Date('2026-01-01T00:00:00.000Z') }),
    ).rejects.toThrow('PERMISSION_DENIED');
  });
});
