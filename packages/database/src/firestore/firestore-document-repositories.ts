import type { Document, DocumentExtraction, TenantContext } from '@pulseos/domain';
import type { Firestore } from 'firebase-admin/firestore';

import type {
  DocumentExtractionRepository,
  DocumentRepositories,
  DocumentRepository,
} from '../repositories/document-ports';
import { documentConverter, documentExtractionConverter } from './document-converters';
import { DOCUMENT_COLLECTIONS, getFirestoreDb } from './firestore-client';
import { FirestoreTenantStore } from './firestore-work-repositories';

/** Firestore document repositories (§32). Same isolation guarantees as `firestore-work-repositories.ts`. */

export class FirestoreDocumentRepository
  extends FirestoreTenantStore<Document>
  implements DocumentRepository
{
  constructor(db: Firestore) {
    super(db, DOCUMENT_COLLECTIONS.documents, documentConverter, 'document');
  }

  async listByOrganization(ctx: TenantContext): Promise<readonly Document[]> {
    return this.runQuery(this.scoped(ctx));
  }
}

export class FirestoreDocumentExtractionRepository
  extends FirestoreTenantStore<DocumentExtraction>
  implements DocumentExtractionRepository
{
  constructor(db: Firestore) {
    super(
      db,
      DOCUMENT_COLLECTIONS.documentExtractions,
      documentExtractionConverter,
      'documentExtraction',
    );
  }

  async findByDocumentId(
    ctx: TenantContext,
    documentId: string,
  ): Promise<DocumentExtraction | null> {
    const [extraction] = await this.runQuery(
      this.scoped(ctx).where('documentId', '==', documentId).limit(1),
    );

    return extraction ?? null;
  }
}

export function createFirestoreDocumentRepositories(
  db: Firestore = getFirestoreDb(),
): DocumentRepositories {
  return {
    documents: new FirestoreDocumentRepository(db),
    extractions: new FirestoreDocumentExtractionRepository(db),
  };
}
