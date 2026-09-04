import { authorize } from '@pulseos/auth';
import type { AgentJobRepository, CodingRunRepository } from '@pulseos/database';
import type { AgentJob, CodingRun, TenantContext } from '@pulseos/domain';

import type { Clock, IdGenerator } from '../ports';

/**
 * "Current runs, history" on an AI employee's profile (§80, Milestone 19)
 * — a read-only aggregation over Milestone 15's `AgentJob`s and Milestone
 * 16's `CodingRun`s, filtered to one employee. A standalone deps type,
 * not an addition to `AgentServiceDeps` — that interface is depended on
 * by every agent-lifecycle call site; a new required field there would
 * force all of them to change for a read-only profile view, the same
 * `WorkServiceDeps` blast-radius reasoning §78 already applies.
 */
export interface AgentActivityServiceDeps {
  readonly agentJobs: AgentJobRepository;
  readonly codingRuns: CodingRunRepository;
  readonly clock: Clock;
  readonly ids: IdGenerator;
}

export interface AgentActivity {
  readonly jobs: readonly AgentJob[];
  readonly codingRuns: readonly CodingRun[];
}

export async function listAgentActivity(
  deps: AgentActivityServiceDeps,
  ctx: TenantContext,
  agentDefinitionId: string,
): Promise<AgentActivity> {
  authorize(ctx, 'agent.read');

  const [allJobs, allRuns] = await Promise.all([
    deps.agentJobs.listByOrganization(ctx),
    deps.codingRuns.listByOrganization(ctx),
  ]);

  return {
    jobs: allJobs
      .filter((job) => job.payload['agentDefinitionId'] === agentDefinitionId)
      .sort((left, right) => right.updatedAt.getTime() - left.updatedAt.getTime()),
    codingRuns: allRuns
      .filter((run) => run.agentDefinitionId === agentDefinitionId)
      .sort((left, right) => right.updatedAt.getTime() - left.updatedAt.getTime()),
  };
}
