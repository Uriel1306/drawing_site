import { MAX_UPLOAD_BYTES } from '@shira/shared';
import { describe, expect, it } from 'vitest';
import { checkPhotoFile } from './photo-format';

const file = (name: string, type = '', size = 10) => {
  const result = new File(['x'], name, { type });
  Object.defineProperty(result, 'size', { value: size });
  return result;
};

describe('checkPhotoFile', () => {
  it.each([
    ['a.jpg', 'image/jpeg', 'web'],
    ['a.JPEG', '', 'web'],
    ['a.png', '', 'web'],
    ['blob', 'image/webp', 'web'],
    ['IMG_1.HEIC', '', 'heic'],
    ['a.heif', 'application/octet-stream', 'heic'],
    ['blob', 'image/heic', 'heic'],
    ['a.jpg', 'image/heic', 'heic'],
  ])('%s (%s) is %s', (name, type, kind) => {
    expect(checkPhotoFile(file(name, type))).toBe(kind);
  });

  it.each([
    ['a.gif', 'image/gif'],
    ['a.avif', 'image/avif'],
    ['a.svg', 'image/svg+xml'],
    ['heic', ''],
    ['a.heic.pdf', ''],
  ])('rejects %s', (name, type) => {
    expect(() => checkPhotoFile(file(name, type))).toThrow(expect.objectContaining({ reason: 'UNSUPPORTED_FORMAT' }));
  });

  it('enforces the shared size limit, inclusive', () => {
    expect(checkPhotoFile(file('a.jpg', '', MAX_UPLOAD_BYTES))).toBe('web');
    expect(() => checkPhotoFile(file('a.jpg', '', MAX_UPLOAD_BYTES + 1))).toThrow(
      expect.objectContaining({ reason: 'FILE_TOO_LARGE' }),
    );
    expect(() => checkPhotoFile(file('a.jpg', '', 0))).toThrow(expect.objectContaining({ reason: 'EMPTY_FILE' }));
  });
});
