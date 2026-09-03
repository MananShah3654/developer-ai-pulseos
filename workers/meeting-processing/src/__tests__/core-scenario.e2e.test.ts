import { beforeEach, describe, expect, it } from 'vitest';

import {
  assignWorkItemForContext,
  createProjectForContext,
  fixedClock,
  sequentialIdGenerator,
  uploadMeetingForContext,
} from '@pulseos/application';
import {
  decideApproval,
  MockAIModelProvider,
  MockTranscriptionProvider,
  proposeJiraAction,
} from '@pulseos/ai';
import {
  createInMemoryAiRepositories,
  createInMemoryIntegrationRepositories,
  createInMemoryMeetingRepositories,
  createInMemoryWorkRepositories,
  InMemoryAgentJobRepository,
} from '@pulseos/database';
import {
  connectIntegration,
  createJiraProjectMapping,
  rankWorkItemsForDeveloper,
  type Role,
  type TenantContext,
} from '@pulseos/domain';
import { InProcessEventPublisher } from '@pulseos/events';
import { MockJiraService } from '@pulseos/integrations-jira';
import type { ObjectStorage } from '@pulseos/storage';

import { processMeeting } from '../process-meeting';

/**
 * MILESTONE 9 REQUIRED TEST — the platform's core demo scenario (§4, §58):
 * "upload a meeting → AI extracts a bug with assignee/reviewer/QA/deadline
 * → manager approves → Jira issue created → developer sees it as #1 focus."
 *
 * Composes what Milestones 4, 6, and 9 already built and tested separately
 * — this is the vertical slice, exercised end to end in one run.
 */

const NOW = new Date('2026-01-01T00:00:00.000Z');

function ctxFor(roles: Role[], organizationId = 'org_a', userId = 'user_a'): TenantContext {
  return { userId, organizationId, membershipId: `mem_${userId}`, roles };
}

function inMemoryObjectStorage(): ObjectStorage {
  const files = new Map<string, Buffer>();

  return {
    async upload(ref, data) {
      files.set(ref, data);
    },
    async download(ref) {
      const data = files.get(ref);
      if (data === undefined) throw new Error(`no object at ${ref}`);
      return data;
    },
    async delete(ref) {
      files.delete(ref);
    },
    async getSignedDownloadUrl() {
      return null;
    },
  };
}

describe('Core scenario (Milestone 9 exit condition)', () => {
  let work: ReturnType<typeof createInMemoryWorkRepositories>;
  let ai: ReturnType<typeof createInMemoryAiRepositories>;
  let meetings: ReturnType<typeof createInMemoryMeetingRepositories>;
  let integrations: ReturnType<typeof createInMemoryIntegrationRepositories>;
  let storage: ObjectStorage;
  let clock: ReturnType<typeof fixedClock>;
  let ids: ReturnType<typeof sequentialIdGenerator>;
  let jira: MockJiraService;
  let agentJobs: InMemoryAgentJobRepository;

  let ownerCtx: TenantContext;
  let developerCtx: TenantContext;
  let projectId: string;

  beforeEach(async () => {
    work = createInMemoryWorkRepositories();
    ai = createInMemoryAiRepositories();
    meetings = createInMemoryMeetingRepositories();
    integrations = createInMemoryIntegrationRepositories();
    storage = inMemoryObjectStorage();
    clock = fixedClock(NOW);
    ids = sequentialIdGenerator();
    jira = new MockJiraService('DEMO');
    agentJobs = new InMemoryAgentJobRepository();

    ownerCtx = ctxFor(['OWNER']);
    developerCtx = ctxFor(['DEVELOPER'], 'org_a', 'user_dev');

    const project = await createProjectForContext({ work, clock, ids }, ownerCtx, {
      name: 'Payment Platform',
    });
    projectId = project.id;

    const account = await integrations.integrationAccounts.create(
      ownerCtx,
      connectIntegration({
        id: 'integ_1',
        organizationId: ownerCtx.organizationId,
        provider: 'JIRA',
        mock: true,
        baseUrl: 'https://mock-jira.local',
        connectedByUserId: ownerCtx.userId,
        now: NOW,
      }),
    );
    await integrations.jiraProjectMappings.create(
      ownerCtx,
      createJiraProjectMapping({
        id: 'jmap_1',
        organizationId: ownerCtx.organizationId,
        projectId,
        jiraProjectKey: 'DEMO',
        integrationAccountId: account.id,
        now: NOW,
      }),
    );
  });

  it('meeting → bug proposal → approval → Jira issue → developer #1 focus', async () => {
    // 1. Upload a meeting (a plain-text transcript standing in for a real
    // recording — see MockTranscriptionProvider's own doc comment).
    const transcript = Buffer.from(
      [
        'Good morning everyone, quick standup.',
        'Refund processing is critical and broken today, customers affected, production down.',
        'Manish will fix the refund API today.',
      ].join('\n'),
    );

    const meeting = await uploadMeetingForContext(
      { meetings, storage, events: new InProcessEventPublisher(), clock, ids },
      ownerCtx,
      { fileName: 'standup.mp3', mimeType: 'audio/mpeg', data: transcript, projectId },
    );

    // 2. Transcribe + extract + propose.
    const result = await processMeeting(
      {
        work: { work, clock, ids },
        ai,
        meetings,
        storage,
        provider: new MockAIModelProvider(),
        transcription: new MockTranscriptionProvider(),
        events: new InProcessEventPublisher(),
        ids,
      },
      ownerCtx,
      meeting.id,
    );

    expect(result.meeting.status).toBe('ANALYZED');
    expect(result.commitments.length).toBeGreaterThan(0);

    const bugApproval = result.approvals.find((approval) => {
      const payload = approval.payload as { workItemType?: string; title?: string };
      return payload.workItemType === 'BUG';
    });
    expect(bugApproval).toBeDefined();

    // 3. Manager approves — creates a real, CRITICAL, due-today WorkItem.
    const decided = await decideApproval(
      { work, clock, ids, ai, integrations, jira, agentJobs },
      ownerCtx,
      bugApproval!.id,
      'APPROVE',
    );
    expect(decided.status).toBe('APPROVED');

    const executionResult = decided.executionResult as { workItemId: string };
    const workItem = await work.workItems.findById(ownerCtx, executionResult.workItemId);

    expect(workItem?.priority).toBe('CRITICAL');
    expect(workItem?.dueAt).not.toBeNull();
    expect(workItem?.source).toBe('MEETING');
    expect(workItem?.externalLinks).toContainEqual(
      expect.objectContaining({ type: 'MEETING', externalId: meeting.id }),
    );

    // 4. Assigned to the developer.
    await assignWorkItemForContext(
      { work, clock, ids },
      ownerCtx,
      workItem!.id,
      developerCtx.userId,
    );

    // 5. Manager proposes and approves a matching Jira issue.
    const jiraProposal = await proposeJiraAction(
      { work, clock, ids, ai, integrations, jira, agentJobs },
      ownerCtx,
      {
        projectId,
        targetWorkItemId: workItem!.id,
        payload: {
          actionType: 'jira.createIssue',
          issueType: 'Bug',
          summary: workItem!.title,
          description: workItem!.description,
        },
      },
    );
    const jiraDecided = await decideApproval(
      { work, clock, ids, ai, integrations, jira, agentJobs },
      ownerCtx,
      jiraProposal.approval.id,
      'APPROVE',
    );
    expect(jiraDecided.status).toBe('APPROVED');
    expect(jiraDecided.executedAt).not.toBeNull();

    const linkedWorkItem = await work.workItems.findById(ownerCtx, workItem!.id);
    expect(linkedWorkItem?.externalLinks).toContainEqual(
      expect.objectContaining({ type: 'JIRA_ISSUE' }),
    );

    // 6. Developer's Focus Cockpit ranks it #1, with real reasons.
    const developerItems = await work.workItems.list(developerCtx, {
      assigneeId: developerCtx.userId,
    });
    const ranked = rankWorkItemsForDeveloper(developerItems, NOW);

    expect(ranked[0]?.workItemId).toBe(workItem!.id);
    expect(ranked[0]?.reasons).toContain('Critical priority');
  });
});
