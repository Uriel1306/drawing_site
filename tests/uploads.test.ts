import { afterEach, describe, expect, it, vi } from 'vitest';
import { app } from '../backend/src/app';
import { MAX_UPLOAD_BYTES, UPLOAD_GRACE_SECONDS, uploadResponseSchema } from '../shared/src';
import { filled, ftyp, JPEG, PNG, text, WEBP } from './helpers/bytes';
import { createTestDb } from './helpers/d1';
import { createTestR2 } from './helpers/r2';

function setup() {
  const db = createTestDb();
  const r2 = createTestR2();
  const env = { DB: db, STORAGE: r2.bucket, ENVIRONMENT: 'local', MEDIA_SIGNING_SECRET: 'test-secret' };

  const send = (body: BodyInit, headers: Record<string, string> = {}) =>
    app.request('/api/uploads', { method: 'POST', body, headers }, env);

  const upload = (purpose: string, bytes: Uint8Array<ArrayBuffer>, headers: Record<string, string> = {}) => {
    const form = new FormData();
    form.set('purpose', purpose);
    // Deliberately wrong name and MIME: the server must go by the bytes.
    form.set('file', new File([bytes], 'x.txt', { type: 'text/plain' }));
    return send(form, headers);
  };

  const rows = async () => (await db.prepare('SELECT * FROM pending_uploads').all()).results;

  return { db, r2, env, send, upload, rows };
}

const errorCode = async (response: Response) => ((await response.json()) as { error: { code: string } }).error.code;

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('POST /api/uploads', () => {
  it.each([
    ['order_raw', ftyp('heic', 'mif1'), 'image/heic', 'heic'],
    ['order_display', JPEG, 'image/jpeg', 'jpg'],
    ['order_thumb', WEBP, 'image/webp', 'webp'],
    ['order_raw', PNG, 'image/png', 'png'],
  ])('stores %s as %#', async (purpose, bytes, contentType, extension) => {
    const { r2, upload, rows } = setup();
    const response = await upload(purpose, filled(bytes, 64));

    expect(response.status).toBe(201);
    const body = uploadResponseSchema.parse(await response.json());
    expect(body).toMatchObject({ purpose, contentType, sizeBytes: 64 });
    expect(body.objectKey).toMatch(new RegExp(`^private-orders/[0-9a-f-]{36}\\.${extension}$`));
    expect(r2.objects.get(body.objectKey)?.httpMetadata.contentType).toBe(contentType);
    expect(await rows()).toMatchObject([
      { object_key: body.objectKey, content_type: contentType, size_bytes: 64, purpose, claimed_by_order_id: null },
    ]);
  });

  it.each([
    ['HEIC as display', 'order_display', filled(ftyp('heic'), 64), 415, 'UNSUPPORTED_FORMAT'],
    ['HEIC as thumb', 'order_thumb', filled(ftyp('heic'), 64), 415, 'UNSUPPORTED_FORMAT'],
    ['text renamed', 'order_raw', filled(text('hello world'), 64), 415, 'UNSUPPORTED_FORMAT'],
    ['oversized raw', 'order_raw', filled(JPEG, MAX_UPLOAD_BYTES + 1), 413, 'FILE_TOO_LARGE'],
    ['oversized request', 'order_raw', filled(JPEG, MAX_UPLOAD_BYTES + 100_000), 413, 'FILE_TOO_LARGE'],
    ['thumb of 100KB', 'order_thumb', filled(JPEG, 102_400), 413, 'FILE_TOO_LARGE'],
    ['empty file', 'order_raw', filled([], 0), 400, 'VALIDATION_FAILED'],
    ['unknown purpose', 'gallery', filled(JPEG, 64), 400, 'VALIDATION_FAILED'],
  ])('rejects %s', async (_name, purpose, bytes, status, code) => {
    const { r2, upload, rows } = setup();
    const response = await upload(purpose, bytes);

    expect(response.status).toBe(status);
    expect(await errorCode(response)).toBe(code);
    expect(r2.objects.size).toBe(0);
    expect(await rows()).toEqual([]);
  });

  it('accepts the largest allowed thumbnail and raw file', async () => {
    const { upload } = setup();
    expect((await upload('order_thumb', filled(JPEG, 102_399))).status).toBe(201);
    expect((await upload('order_raw', filled(JPEG, MAX_UPLOAD_BYTES))).status).toBe(201);
  });

  it('rejects a missing file and a non-multipart body', async () => {
    const { send } = setup();
    const form = new FormData();
    form.set('purpose', 'order_raw');
    form.set('file', 'not a file');

    for (const response of [await send(form), await send('{}', { 'Content-Type': 'application/json' })]) {
      expect(response.status).toBe(400);
      expect(await errorCode(response)).toBe('VALIDATION_FAILED');
    }
  });

  it('limits an IP to 60 requests, whatever X-Forwarded-For says', async () => {
    const { upload } = setup();
    for (let call = 0; call < 60; call += 1) {
      expect((await upload('order_raw', filled(JPEG, 16))).status).toBe(201);
    }

    const response = await upload('order_raw', filled(JPEG, 16), { 'X-Forwarded-For': '198.51.100.9' });
    expect(response.status).toBe(429);
    expect(Number(response.headers.get('Retry-After'))).toBeGreaterThan(0);
    expect(await errorCode(response)).toBe('RATE_LIMITED');
  });

  it.each([false, true])('leaves no orphan when the insert fails (delete fails too: %s)', async (deleteFails) => {
    const { db, r2, upload } = setup();
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const prepare = db.prepare.bind(db);
    vi.spyOn(db, 'prepare').mockImplementation((sql) => {
      if (sql.includes('INSERT INTO pending_uploads')) throw new Error('D1 insert failed');
      return prepare(sql);
    });
    if (deleteFails) r2.failNext('delete');

    const response = await upload('order_raw', filled(JPEG, 64));

    expect(response.status).toBe(500);
    expect(await errorCode(response)).toBe('INTERNAL');
    expect(r2.objects.size).toBe(deleteFails ? 1 : 0);
    expect(log.mock.calls.at(-1)?.[0]).toEqual(new Error('D1 insert failed'));
  });

  it('returns a signed link to the thumbnail that lasts as long as the upload', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const { env, upload, rows } = setup();
    const { uploadedAt, previewPath } = uploadResponseSchema.parse(
      await (await upload('order_thumb', filled(JPEG, 64))).json(),
    );
    expect(await rows()).toMatchObject([{ created_at: uploadedAt }]);
    expect(previewPath).toMatch(/^\/api\/media\/private\//);

    const open = () => app.request(previewPath!, {}, env);
    expect((await open()).status).toBe(200);
    vi.setSystemTime((uploadedAt + UPLOAD_GRACE_SECONDS) * 1000);
    expect((await open()).status).toBe(401);
  });

  it.each(['order_raw', 'order_display'])('returns no link for %s', async (purpose) => {
    const { upload } = setup();
    expect(await (await upload(purpose, filled(JPEG, 64))).json()).toMatchObject({ previewPath: null });
  });

  it('keeps the upload when links cannot be signed', async () => {
    const { env, upload, rows } = setup();
    env.MEDIA_SIGNING_SECRET = '';
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const response = await upload('order_thumb', filled(JPEG, 64));

    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ previewPath: null });
    expect(await rows()).toHaveLength(1);
    expect(log).toHaveBeenCalled();
  });
});
