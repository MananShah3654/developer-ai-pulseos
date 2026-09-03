/**
 * @pulseos/worker-event-processing
 *
 * The durable agent-job runtime (§76, Milestone 15) — leasing, retries,
 * checkpoints, dead-lettering, and approval-wait/resume for AI-workforce
 * assignments running outside an HTTP request. Deploys as a separate
 * Cloud Run service later; runs in-process via `runWorkerOnce` for now,
 * the same "no deployed worker infrastructure yet" reasoning every other
 * synchronous processing path in this repo already documents.
 */

export * from './agent-job-runtime';
export * from './coding-run-executor';
export * from './planned-task-executor';

import type { AgentJobExecutor } from './agent-job-runtime';
import { CODING_ASSIGNMENT_JOB_TYPE, executeCodingAssignment } from './coding-run-executor';
import { executePlannedTask, PLANNED_TASK_JOB_TYPE } from './planned-task-executor';

/** The registered executors this worker knows how to run. */
export function defaultAgentJobExecutors(): Readonly<Record<string, AgentJobExecutor>> {
  return {
    [PLANNED_TASK_JOB_TYPE]: executePlannedTask,
    [CODING_ASSIGNMENT_JOB_TYPE]: executeCodingAssignment,
  };
}
