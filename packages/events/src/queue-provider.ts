/**
 * Queue abstraction for the durable agent-job runtime (§76, Milestone 15).
 *
 * Deliberately minimal — a `QueueProvider` only ever needs enough to wake a
 * worker at the right time; the job itself is already durably persisted by
 * the caller (`AgentJobRepository`) before `enqueue` is ever called, so
 * this package never needs to depend on `@pulseos/domain`'s `AgentJob`
 * shape at all.
 */
export interface EnqueueJobInput {
  readonly jobId: string;
  readonly organizationId: string;
  readonly scheduledAt: Date;
}

export interface QueueProvider {
  readonly name: string;
  enqueue(input: EnqueueJobInput): Promise<void>;
}
