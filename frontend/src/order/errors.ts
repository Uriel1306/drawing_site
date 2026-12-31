import { MAX_UPLOAD_BYTES } from '@shira/shared';
import { ApiRequestError } from '../api';
import { ImageError, type ImageErrorReason } from '../images';

/** `field` errors are about the chosen photo; `system` errors can be retried with the same one. */
export interface OrderError {
  kind: 'field' | 'system';
  message: string;
  /** Unix second before which a retry would be refused. */
  retryAt?: number;
}

const MAX_MB = MAX_UPLOAD_BYTES / 1024 / 1024;
const TOO_LARGE = `הקובץ גדול מדי. אפשר להעלות תמונה עד ${MAX_MB}MB.`;
const UNSUPPORTED = 'אי אפשר להעלות קובץ מהסוג הזה. בחרו תמונת JPG, PNG, WebP או HEIC.';
const GENERIC = 'משהו השתבש אצלנו והתמונה לא נוספה לעגלה. נסו שוב.';

const PHOTO_MESSAGES: Record<Exclude<ImageErrorReason, 'DECODER_LOAD_FAILED'>, string> = {
  EMPTY_FILE: 'הקובץ ריק. בחרו תמונה אחרת.',
  FILE_TOO_LARGE: TOO_LARGE,
  UNSUPPORTED_FORMAT: UNSUPPORTED,
  DECODE_FAILED: 'לא הצלחנו לפתוח את התמונה. ייתכן שהקובץ פגום, בחרו תמונה אחרת.',
  ENCODE_FAILED: 'לא הצלחנו לעבד את התמונה במכשיר הזה. נסו תמונה אחרת או קטנה יותר.',
};

const field = (message: string): OrderError => ({ kind: 'field', message });
const system = (message: string): OrderError => ({ kind: 'system', message });

/** "דקה" or "3 דקות", rounded up. */
export function waitText(seconds: number): string {
  const minutes = Math.ceil(seconds / 60);
  return minutes === 1 ? 'דקה' : `${minutes} דקות`;
}

export function toOrderError(error: unknown, now: number): OrderError {
  if (error instanceof ImageError) {
    return error.reason === 'DECODER_LOAD_FAILED'
      ? system('לא הצלחנו לטעון את הכלי שממיר תמונות אייפון. בדקו את החיבור לאינטרנט ונסו שוב.')
      : field(PHOTO_MESSAGES[error.reason]);
  }
  if (!(error instanceof ApiRequestError)) return system(GENERIC);

  switch (error.code) {
    case 'FILE_TOO_LARGE':
      return field(TOO_LARGE);
    case 'UNSUPPORTED_FORMAT':
      return field(UNSUPPORTED);
    case 'NETWORK':
      return system('החיבור נקטע והתמונה לא נוספה לעגלה. בדקו את האינטרנט ונסו שוב.');
    case 'RATE_LIMITED': {
      const seconds = error.retryAfterSeconds ?? 60;
      return { ...system(`הועלו הרבה תמונות בזמן קצר. נסו שוב בעוד ${waitText(seconds)}.`), retryAt: now + seconds };
    }
    default:
      return system(GENERIC);
  }
}
