import { MAX_UPLOAD_BYTES, UPLOAD_CONTENT_TYPES, UPLOAD_EXTENSIONS } from '@shira/shared';
import { useEffect, useRef, useState } from 'react';
import { ImageError } from '../images';
import { checkPhotoFile } from '../images/photo-format';
import { PHOTO_REVIEW } from '../content/photo-review';
import { Ltr } from '../ui/BidiText';
import { Button } from '../ui/Button';
import { FieldError } from '../ui/feedback';
import { toOrderError } from './errors';

// Extensions too: Windows reports no MIME type for HEIC.
const ACCEPT = [...UPLOAD_CONTENT_TYPES, ...Object.values(UPLOAD_EXTENSIONS).flatMap((list) => list.map((ext) => `.${ext}`))].join(',');
const MAX_MB = MAX_UPLOAD_BYTES / 1024 / 1024;

export const PHOTO_INPUT_ID = 'photo';

const messageFor = (error: unknown) => toOrderError(error, 0).message;

/** Shows the chosen file from the device. Nothing is uploaded and no decoder is loaded here. */
function Preview({ file, onUnreadable }: { file: File; onUnreadable: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const [unreadable, setUnreadable] = useState(false);

  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    setUnreadable(false);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  if (unreadable) {
    return (
      <div className="hatch flex aspect-3/4 w-full items-center justify-center rounded-sm p-3">
        <p className="bg-surface p-3 text-center font-medium">תמונת אייפון — תומר ותוצג בהוספה לעגלה</p>
      </div>
    );
  }
  return url ? (
    <img
      src={url}
      alt="התמונה שבחרתם"
      onError={() => {
        // A late error from a URL that was already replaced says nothing about the current file.
        if (checkPhotoFile(file) === 'heic') setUnreadable(true);
        else onUnreadable();
      }}
      className="hatch aspect-3/4 w-full rounded-sm object-contain"
    />
  ) : (
    <div className="hatch aspect-3/4 w-full rounded-sm" />
  );
}

interface PhotoFieldProps {
  file: File | null;
  error: string | null;
  onChange: (file: File | null) => void;
  onError: (message: string | null) => void;
}

export function PhotoField({ file, error, onChange, onError }: PhotoFieldProps) {
  const input = useRef<HTMLInputElement>(null);

  function choose(chosen: File | undefined) {
    if (!chosen) return;
    try {
      checkPhotoFile(chosen);
      onError(null);
      onChange(chosen);
    } catch (reason) {
      onChange(null);
      onError(messageFor(reason));
    }
  }

  return (
    <div>
      <label htmlFor={PHOTO_INPUT_ID} className="text-xl font-bold">
        התמונה שלכם
      </label>
      <p id="photo-hint" className="mt-1 text-muted">
        תמונה חדה ומוארת, שרואים בה את הפנים. <Ltr>JPG</Ltr>, <Ltr>PNG</Ltr>, <Ltr>WebP</Ltr> או <Ltr>HEIC</Ltr>, עד <Ltr>{MAX_MB}MB</Ltr>.
      </p>
      <p id="photo-review" className="mt-3 border-s-2 border-ink ps-3">
        {PHOTO_REVIEW}
      </p>
      <div className={file ? 'mt-3 grid grid-cols-[9rem_1fr] gap-4' : 'mt-3'}>
        {file ? (
          <Preview
            key={`${file.name}-${file.size}-${file.lastModified}`}
            file={file}
            onUnreadable={() => {
              onChange(null);
              onError(messageFor(new ImageError('DECODE_FAILED')));
            }}
          />
        ) : null}
        <div className="relative flex flex-col items-start gap-3">
          <input
            ref={input}
            type="file"
            id={PHOTO_INPUT_ID}
            accept={ACCEPT}
            aria-describedby={error ? 'photo-hint photo-review photo-error' : 'photo-hint photo-review'}
            aria-invalid={error ? true : undefined}
            onChange={(event) => {
              choose(event.target.files?.[0]);
              // Lets the same file be chosen again after it was removed.
              event.target.value = '';
            }}
            className="peer sr-only"
          />
          {file ? (
            <>
              <p className="max-w-full truncate text-sm text-muted">
                <Ltr>{file.name}</Ltr>
              </p>
              <Button variant="secondary" onClick={() => input.current?.click()}>
                החלפת התמונה
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  onChange(null);
                  onError(null);
                  input.current?.focus();
                }}
              >
                הסרת התמונה
              </Button>
            </>
          ) : (
            <label
              htmlFor={PHOTO_INPUT_ID}
              className="hatch flex min-h-44 w-full cursor-pointer items-center justify-center rounded-sm border border-dashed border-control peer-focus-visible:outline-2 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-ink hover:border-ink"
            >
              <span className="bg-surface px-5 py-3 text-lg font-semibold">בחירת תמונה מהמכשיר</span>
            </label>
          )}
        </div>
      </div>
      {error ? <FieldError id="photo-error">{error}</FieldError> : null}
    </div>
  );
}
