import { authorize } from '@pulseos/auth';
import type { CodingRunRepository } from '@pulseos/database';
import { type CodingRun, type TenantContext } from '@pulseos/domain';
import { notFoundError } from '@pulseos/shared';

/**
 * Read access to Developer Agent coding runs (§77, Milestone 16). Starting
 * one lives in `@pulseos/ai`'s `coding-orchestrator.ts` — it needs
 * `AIModelProvider` to draft the code change, which this package cannot
 * depend on (the dependency runs the other way, same reasoning as every
 * other AI-driven proposal here).
 */
export interface CodingRunServiceDeps {
  readonly codingRuns: CodingRunRepository;
}

export async function getCodingRun(
  deps: CodingRunServiceDeps,
  ctx: TenantContext,
  id: string,
): Promise<CodingRun> {
  authorize(ctx, 'agent.read');

  const run = await deps.codingRuns.findById(ctx, id);
  if (run === null) {
    throw notFoundError(`Coding run ${id} not found`, { code: 'coding_run.not_found' });
  }

  return run;
}

export async function listCodingRunsForWorkItem(
  deps: CodingRunServiceDeps,
  ctx: TenantContext,
  workItemId: string,
): Promise<readonly CodingRun[]> {
  authorize(ctx, 'agent.read');

  return deps.codingRuns.listByWorkItem(ctx, workItemId);
}
