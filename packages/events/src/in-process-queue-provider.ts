import type { EnqueueJobInput, QueueProvider } from './queue-provider';

/**
 * What actually runs here (§76, Milestone 15) — `enqueue` is a no-op
 * beyond the job already being persisted, `QUEUED`, by the caller before
 * this is ever reached. There is no deployed push/pull transport to
 * abstract locally, so the runtime (`workers/event-processing`) discovers
 * eligible jobs by querying `AgentJobRepository.listEligibleForLease`
 * directly instead of waiting on a queue message.
 */
export class InProcessQueueProvider implements QueueProvider {
  readonly name = 'in-process';

  async enqueue(_input: EnqueueJobInput): Promise<void> {
    // Intentionally empty — see the class doc comment.
  }
}
