import { assertNonEmptyString } from './validation';

/**
 * `Document` and `DocumentExtraction` (§10, §32, §14).
 *
 * The source file's bytes live in Cloud Storage (`ObjectStorage`); this is
 * metadata only. `DocumentExtraction` stores the *structured* result —
 * summary, requirements, evidence — never the raw extracted page text
 * (§14: "Do not duplicate large transcripts into multiple documents"). A
 * page's full text is re-derived from the stored file if it's ever needed
 * again, not kept a second time here.
 */

export const DOCUMENT_MIME_TYPES = [
  'application/pdf',
  'text/plain',
  'image/png',
  'image/jpeg',
] as const;
export type DocumentMimeType = (typeof DOCUMENT_MIME_TYPES)[number];

export function isDocumentMimeType(value: string): value is DocumentMimeType {
  return (DOCUMENT_MIME_TYPES as readonly string[]).includes(value);
}

export const DOCUMENT_STATUSES = ['UPLOADED', 'PROCESSING', 'ANALYZED', 'FAILED'] as const;
export type DocumentStatus = (typeof DOCUMENT_STATUSES)[number];

export interface Document {
  readonly id: string;
  readonly organizationId: string;
  readonly projectId: string | null;
  readonly fileName: string;
  readonly mimeType: DocumentMimeType;
  readonly sizeBytes: number;
  readonly storageRef: string;
  readonly status: DocumentStatus;
  readonly errorMessage: string | null;
  readonly uploadedByUserId: string;
  readonly uploadedAt: Date;
  readonly updatedAt: Date;
}

export interface UploadDocumentInput {
  id: string;
  organizationId: string;
  projectId?: string | null;
  fileName: string;
  mimeType: DocumentMimeType;
  sizeBytes: number;
  storageRef: string;
  uploadedByUserId: string;
  now: Date;
}

export function uploadDocument({
  id,
  organizationId,
  projectId = null,
  fileName,
  mimeType,
  sizeBytes,
  storageRef,
  uploadedByUserId,
  now,
}: UploadDocumentInput): Document {
  return {
    id,
    organizationId,
    projectId,
    fileName: assertNonEmptyString(fileName, 'File name', { min: 1, max: 255 }),
    mimeType,
    sizeBytes,
    storageRef,
    status: 'UPLOADED',
    errorMessage: null,
    uploadedByUserId,
    uploadedAt: now,
    updatedAt: now,
  };
}

export function markDocumentProcessing(document: Document, now: Date): Document {
  return { ...document, status: 'PROCESSING', updatedAt: now };
}

export function markDocumentAnalyzed(document: Document, now: Date): Document {
  return { ...document, status: 'ANALYZED', errorMessage: null, updatedAt: now };
}

export function markDocumentFailed(document: Document, errorMessage: string, now: Date): Document {
  return { ...document, status: 'FAILED', errorMessage, updatedAt: now };
}

export const EXTRACTED_ITEM_TYPES = ['REQUIREMENT', 'ACTION', 'DECISION', 'RISK', 'BUG'] as const;
export type ExtractedItemType = (typeof EXTRACTED_ITEM_TYPES)[number];

export interface ExtractedItem {
  readonly type: ExtractedItemType;
  readonly title: string;
  readonly description: string;
  readonly pageNumber: number | null;
  /** The `Approval` this item was proposed through, once proposed — null until then. */
  readonly approvalId: string | null;
}

export interface DocumentExtraction {
  readonly id: string;
  readonly organizationId: string;
  readonly documentId: string;
  readonly summary: string;
  readonly items: readonly ExtractedItem[];
  readonly suggestedProjectId: string | null;
  readonly extractedAt: Date;
}

export interface CreateDocumentExtractionInput {
  id: string;
  organizationId: string;
  documentId: string;
  summary: string;
  items: readonly ExtractedItem[];
  suggestedProjectId?: string | null;
  now: Date;
}

export function createDocumentExtraction({
  id,
  organizationId,
  documentId,
  summary,
  items,
  suggestedProjectId = null,
  now,
}: CreateDocumentExtractionInput): DocumentExtraction {
  return {
    id,
    organizationId,
    documentId,
    summary,
    items,
    suggestedProjectId,
    extractedAt: now,
  };
}

/** Records that one extracted item was proposed as an `Approval` — idempotent by intent, not re-derived. */
export function linkExtractedItemToApproval(
  extraction: DocumentExtraction,
  itemIndex: number,
  approvalId: string,
): DocumentExtraction {
  return {
    ...extraction,
    items: extraction.items.map((item, index) =>
      index === itemIndex ? { ...item, approvalId } : item,
    ),
  };
}
