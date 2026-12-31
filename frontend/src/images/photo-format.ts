import { UPLOAD_CONTENT_TYPES, UPLOAD_EXTENSIONS, UPLOAD_RULES } from '@shira/shared';
import { ImageError } from './image-error';

/** `heic` photos need a separate display image; `web` photos are shown as they are. */
export type PhotoKind = 'web' | 'heic';

/** Checks the chosen file before any decoding. The server checks the actual bytes again. */
export function checkPhotoFile(file: File): PhotoKind {
  if (file.size === 0) throw new ImageError('EMPTY_FILE');
  if (file.size > UPLOAD_RULES.order_raw.maxBytes) throw new ImageError('FILE_TOO_LARGE');

  const dot = file.name.lastIndexOf('.');
  const extension = dot < 0 ? '' : file.name.slice(dot + 1).toLowerCase();
  const matches = UPLOAD_CONTENT_TYPES.filter(
    (type) => type === file.type.toLowerCase() || UPLOAD_EXTENSIONS[type].includes(extension),
  );
  if (matches.length === 0) throw new ImageError('UNSUPPORTED_FORMAT');

  return matches.every((type) => UPLOAD_RULES.order_display.types.includes(type)) ? 'web' : 'heic';
}
