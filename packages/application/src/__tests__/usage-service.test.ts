import { beforeEach, describe, expect, it } from 'vitest';

import {
  createInMemoryAiRepositories,
  createInMemoryDocumentRepositories,
  createInMemoryMeetingRepositories,
} from '@pulseos/database';
import {
  AGENT_STEPS,
  attachMeetingSegments,
  completeAgentRun,
  type Role,
  startAgentRun,
  type TenantContext,
  uploadDocument,
  uploadMeeting,
} from '@pulseos/domain';
import { AppError } from '@pulseos/shared';

import { getUsageSummary, type UsageServiceDeps } from '../services/usage-service';

/** MILESTONE 12 REQUIRED TEST: usage tracking (§54) — real numbers from real recorded data, not invented. */

const NOW = new Date('2026-01-01T00:00:00.000Z');

function ctxFor(roles: Role[], organizationId = 'org_a'): TenantContext {
  return { userId: 'user_a', organizationId, membershipId: 'mem_a', roles };
}

/** Drives an AgentRun through every §18 step so it reaches `EXECUTE` — `recordAgentStep` enforces strict order. */
function completedRunWithTokens(
  deps: UsageServiceDeps,
  ctx: TenantContext,
  id: string,
  inputTokens: number | null,
  outputTokens: number | null,
) {
  let run = startAgentRun({
    id,
    organizationId: ctx.organizationId,
    userId: ctx.userId,
    agentName: 'test-agent',
    modelProvider: 'mock',
    promptVersion: 'v1',
    inputSummary: 'test',
    now: NOW,
  });

  for (const step of AGENT_STEPS) {
    run = { ...run, steps: [...run.steps, { step, summary: step, at: NOW }] };
  }

  run = completeAgentRun(run, { result: 'done', now: NOW, inputTokens, outputTokens });

  return deps.ai.agentRuns.create(ctx, run);
}

describe('getUsageSummary (Milestone 12)', () => {
  let deps: UsageServiceDeps;
  let ownerCtx: TenantContext;

  beforeEach(() => {
    deps = {
      ai: createInMemoryAiRepositories(),
      documents: createInMemoryDocumentRepositories(),
      meetings: createInMemoryMeetingRepositories(),
    };
    ownerCtx = ctxFor(['OWNER']);
  });

  it('reports zero usage for an organization with no recorded activity', async () => {
    const summary = await getUsageSummary(deps, ownerCtx);

    expect(summary).toEqual({
      aiRequests: 0,
      inputTokens: 0,
      outputTokens: 0,
      toolCalls: 0,
      meetingsProcessed: 0,
      meetingMinutesProcessed: 0,
      documentsProcessed: 0,
      storageBytes: 0,
    });
  });

  it('sums agent runs, tokens, and tool calls across every recorded run', async () => {
    await completedRunWithTokens(deps, ownerCtx, 'run_1', 100, 50);
    await completedRunWithTokens(deps, ownerCtx, 'run_2', 200, 75);
    await completedRunWithTokens(deps, ownerCtx, 'run_3', null, null); // a generateStructured-backed run — no token data yet

    const summary = await getUsageSummary(deps, ownerCtx);

    expect(summary.aiRequests).toBe(3);
    expect(summary.inputTokens).toBe(300);
    expect(summary.outputTokens).toBe(125);
    expect(summary.toolCalls).toBe(3); // one EXECUTE step per run
  });

  it('derives meeting minutes from the last segment, not an invented duration', async () => {
    const meeting = await deps.meetings.meetings.create(
      ownerCtx,
      uploadMeeting({
        id: 'meeting_1',
        organizationId: ownerCtx.organizationId,
        fileName: 'standup.mp3',
        mimeType: 'audio/mpeg',
        sizeBytes: 4096,
        storageRef: 'ref',
        uploadedByUserId: ownerCtx.userId,
        now: NOW,
      }),
    );

    await deps.meetings.meetings.update(
      ownerCtx,
      attachMeetingSegments(
        meeting,
        [
          { startSeconds: 0, endSeconds: 60, speakerLabel: null, text: 'a' },
          { startSeconds: 60, endSeconds: 150, speakerLabel: null, text: 'b' },
        ],
        NOW,
      ),
    );

    const summary = await getUsageSummary(deps, ownerCtx);

    expect(summary.meetingsProcessed).toBe(1);
    expect(summary.meetingMinutesProcessed).toBe(3); // 150s -> 2.5min, rounded
    expect(summary.storageBytes).toBe(4096);
  });

  it('adds document and meeting storage bytes together', async () => {
    await deps.documents.documents.create(
      ownerCtx,
      uploadDocument({
        id: 'doc_1',
        organizationId: ownerCtx.organizationId,
        fileName: 'spec.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 1000,
        storageRef: 'ref',
        uploadedByUserId: ownerCtx.userId,
        now: NOW,
      }),
    );
    await deps.meetings.meetings.create(
      ownerCtx,
      uploadMeeting({
        id: 'meeting_1',
        organizationId: ownerCtx.organizationId,
        fileName: 'call.mp3',
        mimeType: 'audio/mpeg',
        sizeBytes: 2000,
        storageRef: 'ref',
        uploadedByUserId: ownerCtx.userId,
        now: NOW,
      }),
    );

    const summary = await getUsageSummary(deps, ownerCtx);

    expect(summary.documentsProcessed).toBe(1);
    expect(summary.meetingsProcessed).toBe(1);
    expect(summary.storageBytes).toBe(3000);
  });

  it('is scoped per organization — one tenant never sees another\'s usage', async () => {
    await completedRunWithTokens(deps, ctxFor(['OWNER'], 'org_a'), 'run_a', 10, 5);
    await completedRunWithTokens(deps, ctxFor(['OWNER'], 'org_b'), 'run_b', 999, 999);

    const summary = await getUsageSummary(deps, ctxFor(['OWNER'], 'org_a'));

    expect(summary.aiRequests).toBe(1);
    expect(summary.inputTokens).toBe(10);
  });

  it('refuses without audit.read', async () => {
    const developerCtx = ctxFor(['DEVELOPER']);

    await expect(getUsageSummary(deps, developerCtx)).rejects.toThrowError(AppError);
  });
});
