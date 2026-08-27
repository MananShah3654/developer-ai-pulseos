import { getServerApp } from '@pulseos/auth';
import { externalProviderError, notFoundError } from '@pulseos/shared';
import { getStorage } from 'firebase-admin/storage';

import type { ObjectStorage } from './object-storage';

/**
 * The real Cloud Storage adapter (§15), via `firebase-admin/storage` — the
 * same Admin SDK already bootstrapped in `@pulseos/auth` for Firestore, so
 * this needs no separate GCS client dependency.
 *
 * Real, working code — but this environment's `.env.example` ships
 * `CLOUD_STORAGE_BUCKET` as a placeholder, so `getObjectStorage` never
 * selects this class here. Same "unverified live" situation as
 * `JiraCloudService`/`AnthropicProvider`.
 */
export class GcsObjectStorage implements ObjectStorage {
  constructor(private readonly bucketName: string) {}

  private bucket() {
    return getStorage(getServerApp()).bucket(this.bucketName);
  }

  async upload(ref: string, data: Buffer, contentType: string): Promise<void> {
    try {
      await this.bucket().file(ref).save(data, { contentType, resumable: false });
    } catch (cause) {
      throw externalProviderError(`Cloud Storage upload failed for ${ref}`, {
        code: 'storage.upload_failed',
        details: { ref },
        cause,
      });
    }
  }

  async download(ref: string): Promise<Buffer> {
    try {
      const [contents] = await this.bucket().file(ref).download();
      return contents;
    } catch (cause) {
      throw notFoundError(`No stored object at ${ref}`, {
        code: 'storage.object_not_found',
        details: { ref },
        cause,
      });
    }
  }

  async delete(ref: string): Promise<void> {
    await this.bucket().file(ref).delete({ ignoreNotFound: true });
  }

  async getSignedDownloadUrl(ref: string, ttlSeconds: number): Promise<string> {
    const [url] = await this.bucket()
      .file(ref)
      .getSignedUrl({ action: 'read', expires: Date.now() + ttlSeconds * 1000 });

    return url;
  }
}
