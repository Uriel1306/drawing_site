import type { UploadContentType, UploadPurpose, UploadResponse } from '@shira/shared';

const EXTENSIONS: Record<UploadContentType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
};

export interface NewUpload {
  body: Blob;
  contentType: UploadContentType;
  sizeBytes: number;
  purpose: UploadPurpose;
  now: number;
}

/** Writes an already validated file to R2 and tracks it in D1, so cleanup can find it. */
export async function storeUpload(
  { db, storage }: { db: D1Database; storage: R2Bucket },
  { body, contentType, sizeBytes, purpose, now }: NewUpload,
): Promise<UploadResponse> {
  const objectKey = `private-orders/${crypto.randomUUID()}.${EXTENSIONS[contentType]}`;
  await storage.put(objectKey, body, { httpMetadata: { contentType } });

  try {
    await db
      .prepare(
        'INSERT INTO pending_uploads (object_key, content_type, size_bytes, purpose, created_at) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(objectKey, contentType, sizeBytes, purpose, now)
      .run();
  } catch (error) {
    // Without a row, nothing would ever delete this object.
    try {
      await storage.delete(objectKey);
    } catch (deleteError) {
      console.error('Orphaned upload left in R2:', objectKey, deleteError);
    }
    throw error;
  }

  return { objectKey, purpose, sizeBytes, contentType };
}
