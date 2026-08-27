import { authorize } from '@pulseos/auth';
import type { DocumentRepositories } from '@pulseos/database';
import {
  type Document,
  type DocumentExtraction,
  isDocumentMimeType,
  type TenantContext,
  uploadDocument,
} from '@pulseos/domain';
import { notFoundError, validationError } from '@pulseos/shared';
import { documentStorageRef, type ObjectStorage } from '@pulseos/storage';

import type { Clock, IdGenerator } from '../ports';

/**
 * Document upload (§15, §32, §52).
 *
 * Gated on `meeting.upload` — there is no separate `document.upload`
 * permission in the Milestone 1 matrix; §15/§32 treat meeting recordings and
 * documents as the same category of "bring evidence into the system," and
 * `meeting.upload` is the one permission the matrix already defines for it,
 * available to Product Owner/Manager/Owner. Reused rather than adding a new
 * permission (an authorization-matrix change, per AGENT_PROTOCOL.md's
 * human-approval gate).
 */
export interface DocumentServiceDeps {
  readonly documents: DocumentRepositories;
  readonly storage: ObjectStorage;
  readonly clock: Clock;
  readonly ids: IdGenerator;
}

/** §15: never rely on client-side validation alone. */
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

export interface UploadDocumentInput {
  readonly fileName: string;
  readonly mimeType: string;
  readonly data: Buffer;
  readonly projectId?: string | null;
}

export async function uploadDocumentForContext(
  deps: DocumentServiceDeps,
  ctx: TenantContext,
  input: UploadDocumentInput,
): Promise<Document> {
  authorize(ctx, 'meeting.upload');

  if (!isDocumentMimeType(input.mimeType)) {
    throw validationError(`Unsupported file type: ${input.mimeType}`, {
      code: 'document.mime_type_invalid',
      userMessage: 'Upload a PDF, plain text, or image file.',
    });
  }

  if (input.data.byteLength === 0 || input.data.byteLength > MAX_UPLOAD_BYTES) {
    throw validationError(`Invalid file size: ${input.data.byteLength} bytes`, {
      code: 'document.size_invalid',
      userMessage: `Files must be under ${Math.floor(MAX_UPLOAD_BYTES / (1024 * 1024))}MB.`,
    });
  }

  const now = deps.clock.now();
  const id = deps.ids.next('doc');
  const storageRef = documentStorageRef(ctx.organizationId, id, input.fileName);

  await deps.storage.upload(storageRef, input.data, input.mimeType);

  const document = uploadDocument({
    id,
    organizationId: ctx.organizationId,
    projectId: input.projectId ?? null,
    fileName: input.fileName,
    mimeType: input.mimeType,
    sizeBytes: input.data.byteLength,
    storageRef,
    uploadedByUserId: ctx.userId,
    now,
  });

  return deps.documents.documents.create(ctx, document);
}

export async function listDocuments(
  deps: DocumentServiceDeps,
  ctx: TenantContext,
): Promise<readonly Document[]> {
  authorize(ctx, 'meeting.upload');

  return deps.documents.documents.listByOrganization(ctx);
}

export async function getDocument(
  deps: DocumentServiceDeps,
  ctx: TenantContext,
  documentId: string,
): Promise<Document> {
  authorize(ctx, 'meeting.upload');

  const document = await deps.documents.documents.findById(ctx, documentId);

  if (document === null) {
    throw notFoundError(`No document ${documentId}`, { code: 'document.not_found' });
  }

  return document;
}

export async function getDocumentExtraction(
  deps: DocumentServiceDeps,
  ctx: TenantContext,
  documentId: string,
): Promise<DocumentExtraction | null> {
  authorize(ctx, 'meeting.upload');

  return deps.documents.extractions.findByDocumentId(ctx, documentId);
}
