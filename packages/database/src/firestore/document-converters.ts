import type {
  Document,
  DocumentExtraction,
  DocumentMimeType,
  DocumentStatus,
  ExtractedItem,
} from '@pulseos/domain';
import { Timestamp } from 'firebase-admin/firestore';

/** Domain <-> Firestore mapping for document upload and extraction (§32, §14). */

type Doc = Record<string, unknown>;

function toDate(value: unknown, field: string): Date {
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;

  throw new Error(`Expected a timestamp for ${field}, received ${typeof value}`);
}

function requireString(value: unknown, field: string): string {
  if (typeof value !== 'string') {
    throw new Error(`Expected a string for ${field}, received ${typeof value}`);
  }
  return value;
}

function optionalString(value: unknown): string | null {
  return value === null || value === undefined ? null : String(value);
}

function requireNumber(value: unknown, field: string): number {
  if (typeof value !== 'number') {
    throw new Error(`Expected a number for ${field}, received ${typeof value}`);
  }
  return value;
}

export const documentConverter = {
  toDoc(document: Document): Doc {
    return {
      organizationId: document.organizationId,
      projectId: document.projectId,
      fileName: document.fileName,
      mimeType: document.mimeType,
      sizeBytes: document.sizeBytes,
      storageRef: document.storageRef,
      status: document.status,
      errorMessage: document.errorMessage,
      uploadedByUserId: document.uploadedByUserId,
      uploadedAt: Timestamp.fromDate(document.uploadedAt),
      updatedAt: Timestamp.fromDate(document.updatedAt),
    };
  },

  fromDoc(id: string, doc: Doc): Document {
    return {
      id,
      organizationId: requireString(doc['organizationId'], 'document.organizationId'),
      projectId: optionalString(doc['projectId']),
      fileName: requireString(doc['fileName'], 'document.fileName'),
      mimeType: requireString(doc['mimeType'], 'document.mimeType') as DocumentMimeType,
      sizeBytes: requireNumber(doc['sizeBytes'], 'document.sizeBytes'),
      storageRef: requireString(doc['storageRef'], 'document.storageRef'),
      status: requireString(doc['status'], 'document.status') as DocumentStatus,
      errorMessage: optionalString(doc['errorMessage']),
      uploadedByUserId: requireString(doc['uploadedByUserId'], 'document.uploadedByUserId'),
      uploadedAt: toDate(doc['uploadedAt'], 'document.uploadedAt'),
      updatedAt: toDate(doc['updatedAt'], 'document.updatedAt'),
    };
  },
};

export const documentExtractionConverter = {
  toDoc(extraction: DocumentExtraction): Doc {
    return {
      organizationId: extraction.organizationId,
      documentId: extraction.documentId,
      summary: extraction.summary,
      items: extraction.items.map((item) => ({ ...item })),
      suggestedProjectId: extraction.suggestedProjectId,
      extractedAt: Timestamp.fromDate(extraction.extractedAt),
    };
  },

  fromDoc(id: string, doc: Doc): DocumentExtraction {
    const items = Array.isArray(doc['items']) ? (doc['items'] as ExtractedItem[]) : [];

    return {
      id,
      organizationId: requireString(doc['organizationId'], 'documentExtraction.organizationId'),
      documentId: requireString(doc['documentId'], 'documentExtraction.documentId'),
      summary: requireString(doc['summary'], 'documentExtraction.summary'),
      items: items.map((item) => ({
        type: item.type,
        title: item.title,
        description: item.description,
        pageNumber: item.pageNumber ?? null,
        approvalId: item.approvalId ?? null,
      })),
      suggestedProjectId: optionalString(doc['suggestedProjectId']),
      extractedAt: toDate(doc['extractedAt'], 'documentExtraction.extractedAt'),
    };
  },
};
