import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, normalize, resolve, sep } from 'node:path';

import { notFoundError, validationError } from '@pulseos/shared';

import type { ObjectStorage } from './object-storage';

/**
 * The labelled local-development adapter — used whenever no real Cloud
 * Storage bucket is configured (`getObjectStorage`'s selection mirrors the
 * `EnvSecretStore`/`MockJiraService` "leave blank to run the mock instead"
 * pattern). Files live on local disk, under `.data/storage` by default —
 * gitignored, never committed, and unrelated to any real bucket.
 *
 * TEST AND LOCAL DEVELOPMENT ONLY.
 */
export class LocalDiskObjectStorage implements ObjectStorage {
  private readonly baseDir: string;

  constructor(baseDir = join(process.cwd(), '.data', 'storage')) {
    this.baseDir = resolve(baseDir);
  }

  /** Refuses a ref that would resolve outside the storage root, however it was built. */
  private resolveRef(ref: string): string {
    const resolved = resolve(this.baseDir, normalize(ref));

    if (resolved !== this.baseDir && !resolved.startsWith(this.baseDir + sep)) {
      throw validationError(`Storage ref escapes the local storage root: ${ref}`, {
        code: 'storage.ref_invalid',
      });
    }

    return resolved;
  }

  async upload(ref: string, data: Buffer): Promise<void> {
    const path = this.resolveRef(ref);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, data);
  }

  async download(ref: string): Promise<Buffer> {
    const path = this.resolveRef(ref);

    try {
      return await readFile(path);
    } catch (cause) {
      throw notFoundError(`No stored object at ${ref}`, {
        code: 'storage.object_not_found',
        details: { ref },
        cause,
      });
    }
  }

  async delete(ref: string): Promise<void> {
    const path = this.resolveRef(ref);
    await rm(path, { force: true });
  }

  /** Local disk has no signed-URL mechanism — callers fall back to authenticated `download`. */
  async getSignedDownloadUrl(): Promise<string | null> {
    return null;
  }
}
