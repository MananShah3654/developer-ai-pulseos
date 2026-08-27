import type { WorkServiceDeps } from '@pulseos/application';
import {
  type AgentRun,
  type Approval,
  type DocumentExtraction,
  createDocumentExtraction,
  type Document,
  markDocumentAnalyzed,
  markDocumentFailed,
  markDocumentProcessing,
  type TenantContext,
} from '@pulseos/domain';
import {
  DOCUMENT_EXTRACTION_SYSTEM_PROMPT,
  type DocumentExtractionResult,
  DocumentExtractionResultSchema,
  proposeWorkFromDocumentExtraction,
  type AIModelProvider,
} from '@pulseos/ai';
import type { AiRepositories, DocumentRepositories } from '@pulseos/database';
import { createDomainEvent, type EventPublisher } from '@pulseos/events';
import { AppError, notFoundError } from '@pulseos/shared';
import type { ObjectStorage } from '@pulseos/storage';

import { buildDeterministicExtraction } from './deterministic-extraction';
import { type ExtractedPages, extractPdfPages, extractTxtPages } from './extract-text';

/**
 * The document processing pipeline (§32): Upload → Cloud Storage →
 * [would be `document.uploaded` on a real queue] → extraction →
 * `document.analyzed` → duplicate-checked proposals, one `Approval` per
 * extracted item. Runs in-process rather than as a deployed Cloud Run
 * worker for now — `workers/*`'s own Milestone 0 doc comment already says
 * "deploys as a separate Cloud Run service later," and the cost-control
 * non-goals (§55) rule out an always-on worker fleet before there's a real
 * need for one.
 */

export interface ProcessDocumentDeps {
  readonly work: WorkServiceDeps;
  readonly ai: AiRepositories;
  readonly documents: DocumentRepositories;
  readonly storage: ObjectStorage;
  readonly provider: AIModelProvider;
  readonly events: EventPublisher;
  readonly ids: { next(prefix: string): string };
}

export interface ProcessDocumentResult {
  readonly document: Document;
  /** `null` when processing failed — `document.status === 'FAILED'` and `document.errorMessage` explains why. */
  readonly extraction: DocumentExtraction | null;
  readonly agentRun: AgentRun | null;
  readonly approvals: readonly Approval[];
}

function pagesFor(document: Document, fileBytes: Buffer): Promise<ExtractedPages> | ExtractedPages {
  if (document.mimeType === 'application/pdf') return extractPdfPages(fileBytes);
  if (document.mimeType === 'text/plain') return extractTxtPages(fileBytes);

  // Images: no OCR/vision extraction in this environment (never faked) — an
  // empty page means the deterministic heuristic honestly finds nothing,
  // and a real vision-capable provider is a documented follow-up.
  return { totalPages: 1, pages: [''] };
}

function buildPrompt(
  document: Document,
  pages: ExtractedPages,
  draft: DocumentExtractionResult,
): string {
  return [
    `Document: ${document.fileName}`,
    `Page count: ${pages.totalPages}`,
    '',
    'Full page text:',
    pages.pages.map((text, index) => `--- Page ${index + 1} ---\n${text}`).join('\n\n'),
    '',
    "Deterministic draft extraction (a starting point — refine it using the page text above, but don't invent content or page numbers it doesn't support):",
    JSON.stringify(draft),
  ].join('\n');
}

export async function processDocument(
  deps: ProcessDocumentDeps,
  ctx: TenantContext,
  documentId: string,
): Promise<ProcessDocumentResult> {
  const uploaded = await deps.documents.documents.findById(ctx, documentId);
  if (uploaded === null) {
    throw notFoundError(`No document ${documentId}`, { code: 'document.not_found' });
  }

  let document = await deps.documents.documents.update(
    ctx,
    markDocumentProcessing(uploaded, new Date()),
  );

  try {
    const fileBytes = await deps.storage.download(document.storageRef);
    const pages = await pagesFor(document, fileBytes);
    const draft = buildDeterministicExtraction(pages.pages);

    const extractionResult = await deps.provider.generateStructured({
      system: DOCUMENT_EXTRACTION_SYSTEM_PROMPT,
      prompt: buildPrompt(document, pages, draft),
      schema: DocumentExtractionResultSchema,
      schemaName: 'DocumentExtractionResult',
    });

    const extraction = await deps.documents.extractions.create(
      ctx,
      createDocumentExtraction({
        id: deps.ids.next('extract'),
        organizationId: ctx.organizationId,
        documentId: document.id,
        summary: extractionResult.summary,
        items: extractionResult.items.map((item) => ({ ...item, approvalId: null })),
        suggestedProjectId: null,
        now: new Date(),
      }),
    );

    document = await deps.documents.documents.update(
      ctx,
      markDocumentAnalyzed(document, new Date()),
    );

    await deps.events.publish(
      createDomainEvent({
        id: deps.ids.next('evt'),
        type: 'document.analyzed',
        organizationId: ctx.organizationId,
        entityId: document.id,
        correlationId: deps.ids.next('corr'),
        payload: { documentId: document.id, itemCount: extraction.items.length },
        now: new Date(),
      }),
    );

    let agentRun: AgentRun | null = null;
    let approvals: readonly Approval[] = [];

    if (document.projectId !== null && extraction.items.length > 0) {
      const proposal = await proposeWorkFromDocumentExtraction({ ...deps.work, ai: deps.ai }, ctx, {
        documentId: document.id,
        projectId: document.projectId,
        extraction: extractionResult,
      });

      agentRun = proposal.agentRun;
      approvals = proposal.approvals;
    }

    return { document, extraction, agentRun, approvals };
  } catch (error) {
    const failed = await deps.documents.documents.update(
      ctx,
      markDocumentFailed(document, AppError.from(error).message, new Date()),
    );

    return { document: failed, extraction: null, agentRun: null, approvals: [] };
  }
}
