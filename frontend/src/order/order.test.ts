import { UPLOAD_GRACE_SECONDS, type UploadPurpose, type UploadResponse } from '@shira/shared';
import { describe, expect, it, vi } from 'vitest';
import { ApiRequestError } from '../api';
import { ImageError, type PreparedPhoto } from '../images';
import { toOrderError } from './errors';
import { createPhotoSession, submitPhoto } from './submit-photo';
import { IDLE, submissionReducer, type SubmissionEvent, type SubmissionState } from './submission';

const NOW = 1_800_000_000;
const file = new File(['raw'], 'a.jpg', { type: 'image/jpeg' });
const web: PreparedPhoto = { raw: file, display: null, thumb: new Blob(['t']) };
const heic: PreparedPhoto = { ...web, display: new Blob(['d']) };

function setup(prepared: PreparedPhoto) {
  let time = NOW;
  const calls: UploadPurpose[] = [];
  const fail = new Set<UploadPurpose>();
  const stages: unknown[] = [];
  const upload = vi.fn(async (_blob: Blob, purpose: UploadPurpose): Promise<UploadResponse> => {
    calls.push(purpose);
    if (fail.has(purpose)) throw new ApiRequestError('NETWORK');
    return {
      objectKey: `private-orders/${purpose}-${calls.length}`,
      purpose,
      sizeBytes: 1,
      contentType: 'image/jpeg',
      uploadedAt: time,
      previewPath: purpose === 'order_thumb' ? '/signed' : null,
    };
  });
  const prepare = vi.fn(async () => prepared);
  const session = createPhotoSession(file);
  const run = (signal = new AbortController().signal) =>
    submitPhoto(session, { prepare, upload, signal, now: () => time, onStage: (stage) => stages.push(stage) });
  return { run, calls, fail, stages, prepare, advance: (seconds: number) => (time += seconds) };
}

describe('submitPhoto', () => {
  it('uploads the smallest file first and reuses raw as display for web photos', async () => {
    const { run, calls, stages } = setup(web);
    expect(await run()).toEqual({
      objectKeys: {
        raw: 'private-orders/order_raw-2',
        display: 'private-orders/order_raw-2',
        thumb: 'private-orders/order_thumb-1',
      },
      previewPath: '/signed',
      uploadedAt: NOW,
    });
    expect(calls).toEqual(['order_thumb', 'order_raw']);
    expect(stages).toEqual([
      { phase: 'preparing' },
      { phase: 'uploading', current: 1, total: 2 },
      { phase: 'uploading', current: 2, total: 2 },
    ]);
  });

  it('uploads a separate display image for HEIC', async () => {
    const { run, calls } = setup(heic);
    const { objectKeys } = await run();
    expect(calls).toEqual(['order_thumb', 'order_display', 'order_raw']);
    expect(objectKeys.display).toBe('private-orders/order_display-2');
  });

  it('resumes after a partial failure without repeating work, dated by the oldest upload', async () => {
    const { run, calls, fail, prepare, advance } = setup(web);
    fail.add('order_raw');
    await expect(run()).rejects.toThrow(ApiRequestError);

    fail.clear();
    advance(60);
    expect(await run()).toMatchObject({ uploadedAt: NOW });
    expect(calls).toEqual(['order_thumb', 'order_raw', 'order_raw']);
    expect(prepare).toHaveBeenCalledTimes(1);
  });

  it('uploads again when an earlier part has expired', async () => {
    const { run, calls, fail, advance } = setup(web);
    fail.add('order_raw');
    await expect(run()).rejects.toThrow();
    fail.clear();
    advance(UPLOAD_GRACE_SECONDS);
    await run();
    expect(calls).toEqual(['order_thumb', 'order_raw', 'order_thumb', 'order_raw']);
  });

  it('stops when cancelled', async () => {
    const { run, calls } = setup(web);
    const controller = new AbortController();
    controller.abort();
    await expect(run(controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
    expect(calls).toEqual([]);
  });
});

describe('submissionReducer', () => {
  const uploading: SubmissionState = { phase: 'uploading', current: 1, total: 2 };
  const error = { kind: 'system', message: 'x' } as const;
  const failed: SubmissionState = { phase: 'error', error };

  it.each<[string, SubmissionState, SubmissionEvent, SubmissionState]>([
    ['starts', IDLE, { type: 'start' }, { phase: 'preparing' }],
    ['retries', failed, { type: 'start' }, { phase: 'preparing' }],
    ['ignores a second start', uploading, { type: 'start' }, uploading],
    ['moves to uploading', { phase: 'preparing' }, { type: 'stage', stage: uploading }, uploading],
    ['ignores a late stage', IDLE, { type: 'stage', stage: uploading }, IDLE],
    ['finishes', uploading, { type: 'added' }, { phase: 'added' }],
    ['fails', uploading, { type: 'failed', error }, failed],
    ['ignores a late failure', IDLE, { type: 'failed', error }, IDLE],
    ['resets', failed, { type: 'reset' }, IDLE],
  ])('%s', (_name, state, event, expected) => {
    expect(submissionReducer(state, event)).toEqual(expected);
  });
});

describe('toOrderError', () => {
  it.each(['EMPTY_FILE', 'FILE_TOO_LARGE', 'UNSUPPORTED_FORMAT', 'DECODE_FAILED', 'ENCODE_FAILED'] as const)(
    'puts %s next to the photo',
    (reason) => {
      expect(toOrderError(new ImageError(reason), NOW).kind).toBe('field');
    },
  );

  it.each(['FILE_TOO_LARGE', 'UNSUPPORTED_FORMAT'] as const)('puts the server answer %s next to the photo', (code) => {
    expect(toOrderError(new ApiRequestError(code), NOW).kind).toBe('field');
  });

  it.each([
    new ImageError('DECODER_LOAD_FAILED'),
    new ApiRequestError('NETWORK'),
    new ApiRequestError('INTERNAL'),
    new ApiRequestError('VALIDATION_FAILED'),
    new TypeError('bug'),
  ])('shows %s as a general error', (error) => {
    expect(toOrderError(error, NOW)).toMatchObject({ kind: 'system' });
  });

  it('says how long to wait after a 429', () => {
    const result = toOrderError(new ApiRequestError('RATE_LIMITED', 61), NOW);
    expect(result).toMatchObject({ kind: 'system', retryAt: NOW + 61 });
    expect(result.message).toContain('2 דקות');
    expect(toOrderError(new ApiRequestError('RATE_LIMITED', 5), NOW).message).toContain('דקה');
  });
});
