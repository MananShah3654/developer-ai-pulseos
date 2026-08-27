import type { Document, DocumentExtraction, TenantContext } from '@pulseos/domain';

/** Repository interfaces for document upload and extraction (§10, §32). */

export interface DocumentRepository {
  create(ctx: TenantContext, document: Document): Promise<Document>;
  findById(ctx: TenantContext, id: string): Promise<Document | null>;
  update(ctx: TenantContext, document: Document): Promise<Document>;
  listByOrganization(ctx: TenantContext): Promise<readonly Document[]>;
}

export interface DocumentExtractionRepository {
  create(ctx: TenantContext, extraction: DocumentExtraction): Promise<DocumentExtraction>;
  update(ctx: TenantContext, extraction: DocumentExtraction): Promise<DocumentExtraction>;
  findByDocumentId(ctx: TenantContext, documentId: string): Promise<DocumentExtraction | null>;
}

export interface DocumentRepositories {
  documents: DocumentRepository;
  extractions: DocumentExtractionRepository;
}
