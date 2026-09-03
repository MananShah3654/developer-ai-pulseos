import { beforeEach, describe, expect, it } from 'vitest';

import {
  createProjectForContext,
  fixedClock,
  sequentialIdGenerator,
  uploadDocumentForContext,
} from '@pulseos/application';
import { decideApproval, MockAIModelProvider } from '@pulseos/ai';
import {
  createInMemoryAiRepositories,
  createInMemoryDocumentRepositories,
  createInMemoryIntegrationRepositories,
  createInMemoryWorkRepositories,
  InMemoryAgentJobRepository,
} from '@pulseos/database';
import type { Role, TenantContext } from '@pulseos/domain';
import { InProcessEventPublisher } from '@pulseos/events';
import { MockJiraService } from '@pulseos/integrations-jira';
import type { ObjectStorage } from '@pulseos/storage';

import { processDocument } from '../process-document';

/**
 * MILESTONE 8 REQUIRED TEST.
 *
 * "Uploading a sample PDF containing an obvious requirement produces a
 * correctly evidence-linked proposal (with page reference) that a manager
 * can review and approve into a real WorkItem, going through the same
 * approval/audit path as Milestone 6." Exercises the full chain: upload →
 * extraction → proposal → approval → evidence-linked WorkItem.
 */

const NOW = new Date('2026-01-01T00:00:00.000Z');

function ctxFor(roles: Role[], organizationId = 'org_a', userId = 'user_a'): TenantContext {
  return { userId, organizationId, membershipId: `mem_${userId}`, roles };
}

/** A hand-built, minimal-but-valid one-page PDF — verified against `unpdf` directly. No fixture binary checked in. */
const FIXTURE_PDF = Buffer.from(
  `%PDF-1.1
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/Resources<</Font<</F1 4 0 R>>>>/MediaBox[0 0 300 144]/Contents 5 0 R>>endobj
4 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj
5 0 obj<</Length 73>>
stream
BT /F1 12 Tf 20 100 Td (The system must support partial refunds for customers.) Tj ET
endstream
endobj
xref
0 6
trailer<</Size 6/Root 1 0 R>>
startxref
0
%%EOF`,
  'latin1',
);

/** Minimal in-memory ObjectStorage — no filesystem side effects for a unit test. */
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

describe('processDocument (Milestone 8)', () => {
  let deps: {
    work: ReturnType<typeof createInMemoryWorkRepositories>;
    ai: ReturnType<typeof createInMemoryAiRepositories>;
    documents: ReturnType<typeof createInMemoryDocumentRepositories>;
    storage: ObjectStorage;
    provider: MockAIModelProvider;
    events: InProcessEventPublisher;
    clock: ReturnType<typeof fixedClock>;
    ids: ReturnType<typeof sequentialIdGenerator>;
  };
  let ownerCtx: TenantContext;
  let projectId: string;

  beforeEach(async () => {
    deps = {
      work: createInMemoryWorkRepositories(),
      ai: createInMemoryAiRepositories(),
      documents: createInMemoryDocumentRepositories(),
      storage: inMemoryObjectStorage(),
      provider: new MockAIModelProvider(),
      events: new InProcessEventPublisher(),
      clock: fixedClock(NOW),
      ids: sequentialIdGenerator(),
    };

    ownerCtx = ctxFor(['OWNER']);

    const project = await createProjectForContext(
      { work: deps.work, clock: deps.clock, ids: deps.ids },
      ownerCtx,
      { name: 'Payment Platform' },
    );
    projectId = project.id;
  });

  it('extracts a page-referenced requirement, proposes it, and approving creates a linked WorkItem', async () => {
    const document = await uploadDocumentForContext(
      { documents: deps.documents, storage: deps.storage, clock: deps.clock, ids: deps.ids },
      ownerCtx,
      { fileName: 'requirements.pdf', mimeType: 'application/pdf', data: FIXTURE_PDF, projectId },
    );

    const result = await processDocument(
      {
        work: { work: deps.work, clock: deps.clock, ids: deps.ids },
        ai: deps.ai,
        documents: deps.documents,
        storage: deps.storage,
        provider: deps.provider,
        events: deps.events,
        ids: deps.ids,
      },
      ownerCtx,
      document.id,
    );

    expect(result.document.status).toBe('ANALYZED');
    expect(result.extraction).not.toBeNull();
    expect(result.extraction?.items.length).toBeGreaterThan(0);

    const requirementItem = result.extraction?.items.find((item) => item.type === 'REQUIREMENT');
    expect(requirementItem?.pageNumber).toBe(1);
    expect(requirementItem?.title).toContain('partial refunds');

    expect(result.approvals.length).toBe(result.extraction?.items.length);
    expect(result.approvals[0]?.status).toBe('PENDING');

    // A manager reviews and approves the first proposal — same path as Milestone 6.
    const decided = await decideApproval(
      {
        work: deps.work,
        clock: deps.clock,
        ids: deps.ids,
        ai: deps.ai,
        // Unused for a work.createFromDocument approval, but WriteOrchestratorDeps
        // requires both — real (if idle) in-memory instances, not a cast.
        integrations: createInMemoryIntegrationRepositories(),
        jira: new MockJiraService(),
        agentJobs: new InMemoryAgentJobRepository(),
      },
      ownerCtx,
      result.approvals[0]!.id,
      'APPROVE',
    );

    expect(decided.status).toBe('APPROVED');
    expect(decided.executedAt).not.toBeNull();

    const createdWorkItems = await deps.work.workItems.list(ownerCtx, { projectId });
    const created = createdWorkItems.find((item) => item.source === 'DOCUMENT');

    expect(created).toBeDefined();
    expect(created?.externalLinks).toContainEqual(
      expect.objectContaining({ type: 'DOCUMENT', externalId: document.id }),
    );
  });

  it('marks the document FAILED rather than silently succeeding when storage has nothing to download', async () => {
    const document = await uploadDocumentForContext(
      { documents: deps.documents, storage: deps.storage, clock: deps.clock, ids: deps.ids },
      ownerCtx,
      {
        fileName: 'orphaned.txt',
        mimeType: 'text/plain',
        data: Buffer.from('placeholder'),
        projectId,
      },
    );

    // Simulate the file having gone missing from storage after upload.
    await deps.storage.delete(document.storageRef);

    const result = await processDocument(
      {
        work: { work: deps.work, clock: deps.clock, ids: deps.ids },
        ai: deps.ai,
        documents: deps.documents,
        storage: deps.storage,
        provider: deps.provider,
        events: deps.events,
        ids: deps.ids,
      },
      ownerCtx,
      document.id,
    );

    expect(result.document.status).toBe('FAILED');
    expect(result.document.errorMessage).not.toBeNull();
    expect(result.extraction).toBeNull();
  });
});
