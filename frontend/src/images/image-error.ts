export type ImageErrorReason =
  | 'EMPTY_FILE'
  | 'FILE_TOO_LARGE'
  | 'UNSUPPORTED_FORMAT'
  | 'DECODE_FAILED'
  | 'DECODER_LOAD_FAILED'
  | 'ENCODE_FAILED';

/** Why a photo could not be prepared. Only `DECODER_LOAD_FAILED` is worth retrying with the same file. */
export class ImageError extends Error {
  constructor(
    readonly reason: ImageErrorReason,
    options?: ErrorOptions,
  ) {
    super(reason, options);
    this.name = 'ImageError';
  }
}
