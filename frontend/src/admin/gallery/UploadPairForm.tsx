import { UPLOAD_CONTENT_TYPES, UPLOAD_EXTENSIONS } from '@shira/shared';
import { useRef, useState, type FormEvent } from 'react';
import { checkPhotoFile } from '../../images/photo-format';
import { prepareGalleryImage, type PreparedGalleryImage } from '../../images/prepare-gallery-image';
import { announce } from '../../ui/announcer';
import { Button } from '../../ui/Button';
import { Banner, FieldError } from '../../ui/feedback';
import { TextField } from '../../ui/TextField';
import { addPair } from '../api';
import { adminMessage } from '../errors';
import { useSession } from '../session';
import { UnsavedGuard } from '../UnsavedGuard';
import { describePair, MAX_DESCRIPTION_LENGTH } from './alts';

const ACCEPT = [...UPLOAD_CONTENT_TYPES, ...Object.values(UPLOAD_EXTENSIONS).flatMap((list) => list.map((ext) => `.${ext}`))].join(',');

const KINDS = ['original', 'drawing'] as const;
type Kind = (typeof KINDS)[number];
const LABELS: Record<Kind, string> = { original: 'הצילום המקורי', drawing: 'הציור' };
type Values<T> = Record<Kind, T>;
const both = <T,>(value: T): Values<T> => ({ original: value, drawing: value });

export function UploadPairForm({ onAdded }: { onAdded: () => void }) {
  const { guard } = useSession();
  const [files, setFiles] = useState<Values<File | null>>(both(null));
  const [description, setDescription] = useState('');
  const [errors, setErrors] = useState<Partial<Record<`${Kind}-file`, string>>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [stage, setStage] = useState<string | null>(null);
  const sending = useRef(false);

  function choose(kind: Kind, file: File | undefined) {
    if (!file) return;
    try {
      checkPhotoFile(file);
      setFiles((previous) => ({ ...previous, [kind]: file }));
      setErrors((previous) => ({ ...previous, [`${kind}-file`]: undefined }));
    } catch (error) {
      setFiles((previous) => ({ ...previous, [kind]: null }));
      setErrors((previous) => ({ ...previous, [`${kind}-file`]: adminMessage(error) }));
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (sending.current) return;
    const next: typeof errors = {};
    for (const kind of KINDS) if (!files[kind]) next[`${kind}-file`] = 'בחרו תמונה.';
    setErrors(next);
    const first = KINDS.map((kind) => `${kind}-file` as const).find((name) => next[name]);
    if (first) {
      document.getElementById(first)?.focus();
      return;
    }

    sending.current = true;
    setFailure(null);
    try {
      const images = {} as Values<PreparedGalleryImage>;
      for (const kind of KINDS) {
        setStage('מכינים את התמונות…');
        try {
          images[kind] = await prepareGalleryImage(files[kind]!);
        } catch (error) {
          setErrors({ [`${kind}-file`]: adminMessage(error) });
          return;
        }
      }
      setStage('מעלים…');
      const { original, drawing } = images;
      const dimensions = ({ smallWidth, width, height }: PreparedGalleryImage) => ({ smallWidth, width, height });
      await guard(
        addPair(
          { ...describePair(description), original: dimensions(original), drawing: dimensions(drawing) },
          { originalSmall: original.small, originalLarge: original.large, drawingSmall: drawing.small, drawingLarge: drawing.large },
        ),
      );
      setFiles(both(null));
      setDescription('');
      announce('הזוג נוסף לסוף הגלריה');
      onAdded();
    } catch (error) {
      setFailure(adminMessage(error, 'הגלריה מלאה. מחקו זוג אחד כדי להוסיף חדש.'));
    } finally {
      sending.current = false;
      setStage(null);
    }
  }

  const dirty = description.trim() !== '' || KINDS.some((kind) => files[kind] !== null);
  return (
    <form noValidate onSubmit={(event) => void submit(event)} className="grid gap-6">
      <div className="grid gap-6 sm:grid-cols-2">
        {KINDS.map((kind) => {
          const error = errors[`${kind}-file`];
          return (
            <div key={kind}>
              <label htmlFor={`${kind}-file`} className="font-semibold">
                {LABELS[kind]}
              </label>
              <input
                type="file"
                id={`${kind}-file`}
                accept={ACCEPT}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `${kind}-file-error` : undefined}
                onChange={(event) => {
                  choose(kind, event.target.files?.[0]);
                  // Lets the same file be chosen again after it was removed.
                  event.target.value = '';
                }}
                className={files[kind] ? 'sr-only' : 'mt-1 block min-h-12 w-full rounded-sm border border-control bg-surface p-2 text-base file:me-3 file:min-h-8 file:border-0 file:bg-ink file:px-3 file:text-paper'}
              />
              {files[kind] ? (
                <p className="mt-1 flex min-h-12 items-center justify-between gap-3 rounded-sm border border-control bg-surface px-3">
                  <bdi dir="ltr" className="min-w-0 truncate">
                    {files[kind].name}
                  </bdi>
                  <button
                    type="button"
                    className="min-h-11 shrink-0 underline underline-offset-4"
                    aria-label={`הסרת ${LABELS[kind]}`}
                    onClick={() => setFiles((previous) => ({ ...previous, [kind]: null }))}
                  >
                    הסרה
                  </button>
                </p>
              ) : null}
              {error ? <FieldError id={`${kind}-file-error`}>{error}</FieldError> : null}
            </div>
          );
        })}
      </div>
      <TextField
        id="pair-description"
        name="pair-description"
        label="מה רואים בתמונה?"
        optional
        hint="כמה מילים. הן מוקראות למי שלא רואה את התמונות."
        autoComplete="off"
        maxLength={MAX_DESCRIPTION_LENGTH}
        placeholder="כלב חום בדשא…"
        value={description}
        error={null}
        onChange={(event) => setDescription(event.target.value)}
      />
      <p className="text-sm text-muted">פרסמו רק תמונות שקיבלתם אישור לפרסם.</p>
      {failure ? <Banner>{failure}</Banner> : null}
      <Button type="submit" aria-disabled={stage !== null} className="sm:justify-self-start">
        {stage ?? 'הוספה לגלריה'}
      </Button>
      <UnsavedGuard when={dirty} />
    </form>
  );
}
