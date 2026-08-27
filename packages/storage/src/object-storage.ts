/**
 * Cloud Storage abstraction (§15) — for meeting recordings, PDFs, screenshots,
 * and other uploaded artifacts. Firestore stores only metadata (§14: "Do not
 * duplicate large transcripts into multiple documents"); the bytes live here.
 *
 * `getSignedDownloadUrl` can return `null` — not every implementation
 * supports it (`LocalDiskObjectStorage` doesn't). §15 explicitly allows
 * "signed URLs OR authenticated backend access" as alternatives; every route
 * in this app uses authenticated backend access (`download`) uniformly, so
 * signed URLs are a real capability where the adapter provides one, never a
 * hard requirement callers depend on.
 */
export interface ObjectStorage {
  upload(ref: string, data: Buffer, contentType: string): Promise<void>;
  download(ref: string): Promise<Buffer>;
  delete(ref: string): Promise<void>;
  getSignedDownloadUrl(ref: string, ttlSeconds: number): Promise<string | null>;
}

/**
 * Tenant-namespaced storage path (§15, §52): every ref lives under the
 * organization it belongs to, so a path never has to be trusted as
 * tenant-scoped — it's structurally true by construction.
 */
export function documentStorageRef(
  organizationId: string,
  documentId: string,
  fileName: string,
): string {
  const safeName = fileName.replaceAll(/[^A-Za-z0-9._-]/g, '_');
  return `organizations/${organizationId}/documents/${documentId}/${safeName}`;
}
