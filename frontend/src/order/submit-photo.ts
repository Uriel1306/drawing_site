import type { UploadPurpose, UploadResponse } from '@shira/shared';
import { isUploadExpired } from '../cart/resolve';
import type { CartItem } from '../cart/schema';
import type { PreparedPhoto } from '../images';

export type SubmitStage = { phase: 'preparing' } | { phase: 'uploading'; current: number; total: number };

/** What was already done for one chosen photo, so a retry repeats nothing. Lives in memory only. */
export interface PhotoSession {
  readonly file: File;
  prepared: PreparedPhoto | null;
  uploaded: Map<UploadPurpose, UploadResponse>;
}

export const createPhotoSession = (file: File): PhotoSession => ({ file, prepared: null, uploaded: new Map() });

interface SubmitOptions {
  prepare: (file: File, signal: AbortSignal) => Promise<PreparedPhoto>;
  upload: (file: Blob, purpose: UploadPurpose, signal: AbortSignal) => Promise<UploadResponse>;
  signal: AbortSignal;
  now: () => number;
  onStage: (stage: SubmitStage) => void;
}

export type SubmittedPhoto = Pick<CartItem, 'objectKeys' | 'previewPath' | 'uploadedAt'>;

/**
 * Prepares and uploads one photo. Resolves only when every part is stored.
 * Parts left behind by a failure are never referenced and are removed by the server's cleanup.
 */
export async function submitPhoto(
  session: PhotoSession,
  { prepare, upload, signal, now, onStage }: SubmitOptions,
): Promise<SubmittedPhoto> {
  signal.throwIfAborted();
  if (!session.prepared) {
    onStage({ phase: 'preparing' });
    session.prepared = await prepare(session.file, signal);
  }
  const { raw, display, thumb } = session.prepared;

  for (const [purpose, { uploadedAt }] of session.uploaded) {
    if (isUploadExpired(uploadedAt, now())) session.uploaded.delete(purpose);
  }

  // Smallest first, so a rate limit or server fault shows up before 20 MB are sent.
  const parts: [UploadPurpose, Blob][] = [
    ['order_thumb', thumb],
    ...(display ? [['order_display', display] satisfies [UploadPurpose, Blob]] : []),
    ['order_raw', raw],
  ];
  const stored = {} as Record<UploadPurpose, UploadResponse>;
  for (const [index, [purpose, blob]] of parts.entries()) {
    let response = session.uploaded.get(purpose);
    if (!response) {
      onStage({ phase: 'uploading', current: index + 1, total: parts.length });
      response = await upload(blob, purpose, signal);
      session.uploaded.set(purpose, response);
    }
    stored[purpose] = response;
  }

  return {
    objectKeys: {
      raw: stored.order_raw.objectKey,
      display: (display ? stored.order_display : stored.order_raw).objectKey,
      thumb: stored.order_thumb.objectKey,
    },
    previewPath: stored.order_thumb.previewPath,
    uploadedAt: Math.min(...Object.values(stored).map((response) => response.uploadedAt)),
  };
}
