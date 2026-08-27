import { isEmulated } from '@pulseos/auth';

import { GcsObjectStorage } from './gcs-object-storage';
import { LocalDiskObjectStorage } from './local-disk-object-storage';
import type { ObjectStorage } from './object-storage';

/**
 * Picks the real adapter or the labelled local one — the same
 * emulator-detection `@pulseos/database`'s Firestore client already uses,
 * plus an explicit bucket check for the case where Firestore runs against
 * production but no bucket has been configured yet.
 */
export function getObjectStorage(env: NodeJS.ProcessEnv = process.env): ObjectStorage {
  const bucket = env['CLOUD_STORAGE_BUCKET'];

  if (isEmulated() || bucket === undefined || bucket.length === 0) {
    return new LocalDiskObjectStorage();
  }

  return new GcsObjectStorage(bucket);
}
