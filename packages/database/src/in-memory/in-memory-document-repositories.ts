import type { Document, DocumentExtraction, TenantContext } from '@pulseos/domain';

import type {
  DocumentExtractionRepository,
  DocumentRepositories,
  DocumentRepository,
} from '../repositories/document-ports';
import { InMemoryTenantStore } from './in-memory-work-repositories';

/**
 * In-memory document repositories (§10, §32).
 *
 * TEST AND LOCAL DEVELOPMENT ONLY — same labeling as `in-memory-work-repositories.ts`.
 */

export class InMemoryDocumentRepository
  extends InMemoryTenantStore<Document>
  implements DocumentRepository
{
  constructor() {
    super('document');
  }

  async listByOrganization(ctx: TenantContext): Promise<readonly Document[]> {
    return this.all(ctx);
  }
}

export class InMemoryDocumentExtractionRepository
  extends InMemoryTenantStore<DocumentExtraction>
  implements DocumentExtractionRepository
{
  constructor() {
    super('documentExtraction');
  }

  async findByDocumentId(
    ctx: TenantContext,
    documentId: string,
  ): Promise<DocumentExtraction | null> {
    return this.all(ctx).find((extraction) => extraction.documentId === documentId) ?? null;
  }
}

export function createInMemoryDocumentRepositories(): DocumentRepositories {
  return {
    documents: new InMemoryDocumentRepository(),
    extractions: new InMemoryDocumentExtractionRepository(),
  };
}
