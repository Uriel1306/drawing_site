import { calculateItemTotal, MAX_ITEM_NOTES_LENGTH, MAX_ITEMS_PER_ORDER, type SiteConfig } from '@shira/shared';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { cartStore, useCart } from '../cart/useCart';
import { PHOTO_REVIEW_SHORT } from '../content/photo-review';
import { announce } from '../ui/announcer';
import { BidiText, Ltr, Price } from '../ui/BidiText';
import { Button } from '../ui/Button';
import { Banner } from '../ui/feedback';
import { useWaiting } from '../ui/useWaiting';
import { FigureStepper } from './FigureStepper';
import { FrameSwatch } from './FrameSwatch';
import { OptionGroup } from './OptionGroup';
import { PHOTO_INPUT_ID, PhotoField } from './PhotoField';
import { isBusy, type SubmissionState } from './submission';
import { useSubmission } from './useSubmission';

interface Errors {
  photo: string | null;
  size: string | null;
  frame: string | null;
}
const NO_ERRORS: Errors = { photo: null, size: null, frame: null };

function stageLabel(state: SubmissionState): string | null {
  if (state.phase === 'preparing') return 'מכינים את התמונה…';
  if (state.phase === 'uploading') return `מעלים… ${state.current} מתוך ${state.total}`;
  return null;
}

export function OrderForm({ config: { pricing, contact, pickupLocation } }: { config: SiteConfig }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { state, submit, cancel, reset } = useSubmission();
  const cartIsFull = useCart().items.length >= MAX_ITEMS_PER_ORDER;

  const [photo, setPhoto] = useState<File | null>(null);
  const [sizeId, setSizeId] = useState<string | null>(null);
  const [frame, setFrame] = useState<string | null>(null);
  const [chosenFigures, setFigures] = useState(1);
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState(NO_ERRORS);

  // The config can change while the form is open.
  const figures = Math.min(chosenFigures, pricing.maxFiguresPerImage);
  const size = pricing.sizes.find((candidate) => candidate.id === sizeId);
  const validFrame = frame !== null && pricing.frames.includes(frame) ? frame : null;

  const busy = isBusy(state);
  const label = stageLabel(state);
  const failure = state.phase === 'error' ? state.error : null;
  const waiting = useWaiting(failure?.retryAt);
  const photoError = errors.photo ?? (failure?.kind === 'field' ? failure.message : null);

  useEffect(() => {
    if (label) announce(label);
  }, [label]);

  function changePhoto(file: File | null) {
    reset();
    setPhoto(file);
  }

  async function addToCart(event: FormEvent) {
    event.preventDefault();
    // Checked before anything is uploaded.
    if (busy || waiting || cartIsFull) return;

    const next: Errors = {
      photo: photo ? null : (errors.photo ?? 'בחרו תמונה כדי להמשיך.'),
      size: size ? null : 'בחרו גודל.',
      frame: validFrame ? null : 'בחרו צבע מסגרת.',
    };
    setErrors(next);
    if (!photo || !size || !validFrame) {
      const first = next.photo ? PHOTO_INPUT_ID : next.size ? 'size' : 'frame';
      document.getElementById(first)?.focus();
      return;
    }

    const uploaded = await submit(photo);
    if (!uploaded) return;
    cartStore.add({ ...uploaded, sizeId: size.id, frame: validFrame, selectedFiguresCount: figures, notes });
    announce('הדיוקן נוסף לעגלה');
    setPhoto(null);
    setNotes('');
    setFigures(1);
    // The cart may already be open: it can be visited while a photo uploads.
    if (window.location.pathname !== '/cart') void navigate('/cart', { state: { background: location } });
  }

  return (
    <form
      noValidate
      onSubmit={(event) => void addToCart(event)}
      className="group/form grid gap-10 lg:grid-cols-[1fr_22rem] lg:gap-16"
    >
      <fieldset disabled={busy} className="grid min-w-0 gap-10 disabled:opacity-60">
        <legend className="sr-only">פרטי הדיוקן</legend>
        <PhotoField
          file={photo}
          error={photoError}
          onChange={changePhoto}
          onError={(message) => setErrors((previous) => ({ ...previous, photo: message }))}
        />

        <OptionGroup
          name="size"
          legend="גודל"
          className="sm:grid-cols-2"
          options={pricing.sizes.map((option) => ({
            value: option.id,
            label: option.label,
            detail: <BidiText>{option.dimensions}</BidiText>,
            end: (
              <span className="text-lg font-bold">
                <Price ils={option.priceIls} />
              </span>
            ),
          }))}
          value={size?.id ?? null}
          error={errors.size}
          onChange={(value) => {
            setSizeId(value);
            setErrors((previous) => ({ ...previous, size: null }));
          }}
        />

        <OptionGroup
          name="frame"
          legend="צבע מסגרת"
          hint="המסגרת כלולה במחיר."
          className="grid-cols-[repeat(auto-fit,minmax(6.5rem,1fr))]"
          options={pricing.frames.map((option) => ({
            value: option,
            label: option,
            start: <FrameSwatch label={option} />,
          }))}
          value={validFrame}
          error={errors.frame}
          onChange={(value) => {
            setFrame(value);
            setErrors((previous) => ({ ...previous, frame: null }));
          }}
        />

        <div>
          <h2 id="figures-label" className="text-xl font-bold">
            כמה דמויות מופיעות בתמונה?
          </h2>
          <p id="figures-hint" className="mt-1 mb-3 text-muted">
            ספרו רק את מי שתרצו שאצייר, אנשים וחיות מחמד. דמות אחת כלולה במחיר, וכל דמות נוספת מוסיפה <Price ils={pricing.extraFigureFeeIls} />. עד{' '}
            <Ltr>{pricing.maxFiguresPerImage}</Ltr> דמויות בציור.
          </p>
          <FigureStepper value={figures} max={pricing.maxFiguresPerImage} onChange={setFigures} />
        </div>

        <div>
          <label htmlFor="notes" className="text-xl font-bold">
            הערות לציור הזה <span className="font-normal text-muted">(לא חובה)</span>
          </label>
          <p id="notes-hint" className="mt-1 mb-3 text-muted">
            למשל: להשמיט את הרקע, או פרט שחשוב לכם שיופיע.
          </p>
          <textarea
            id="notes"
            name="notes"
            autoComplete="off"
            rows={3}
            maxLength={MAX_ITEM_NOTES_LENGTH}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            aria-describedby="notes-hint"
            className="block w-full scroll-mb-8 rounded-sm border border-control bg-surface p-3 text-base"
          />
        </div>

        <ul className="grid gap-2 border-s-2 border-ink ps-4">
          <li>ייתכן שהתמונה תיחתך מעט בהתאמה למסגרת.</li>
          <li>
            התמונה נשמרת באופן פרטי ומשמשת לציור בלבד.{' '}
            <Link to="/privacy" className="inline-flex min-h-11 items-center underline underline-offset-4">
              מדיניות הפרטיות
            </Link>
          </li>
        </ul>
      </fieldset>

      {/* While typing on a phone, the bar leaves its fixed place so the keyboard cannot push it over the text. */}
      <div className="sticky bottom-0 z-5 -mx-4 self-end border-t border-hairline bg-paper px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] group-has-[textarea:focus]/form:static lg:top-24 lg:bottom-auto lg:mx-0 lg:self-start lg:rounded-sm lg:border lg:border-control lg:p-6">
        {cartIsFull ? (
          <div className="mb-3">
            <Banner tone="notice">
              אפשר להזמין עד <Ltr>{MAX_ITEMS_PER_ORDER}</Ltr> דיוקנאות בהזמנה אחת. השלימו את ההזמנה הזו, ואחריה אפשר לפתוח חדשה.
            </Banner>
          </div>
        ) : null}
        {failure?.kind === 'system' ? (
          <div className="mb-3">
            <Banner>{failure.message}</Banner>
          </div>
        ) : null}
        <p className="flex items-baseline justify-between text-lg font-bold">
          <span>מחיר</span>
          {size ? (
            <Price ils={calculateItemTotal(pricing, { sizeId: size.id, figuresCount: figures })} />
          ) : (
            <span className="font-normal text-muted">בחרו גודל</span>
          )}
        </p>
        <p className="hidden text-muted lg:block">
          זמן הכנה: <BidiText>{contact.turnaroundText}</BidiText>. איסוף עצמי:{' '}
          <BidiText>{pickupLocation}</BidiText>.
        </p>
        <div className="mt-2 flex gap-3 lg:mt-4">
          <Button type="submit" aria-disabled={busy || waiting || cartIsFull} className="grow">
            {label ? <BidiText>{label}</BidiText> : failure?.kind === 'system' ? 'ניסיון נוסף' : 'הוסף לעגלה'}
          </Button>
          {busy ? (
            <Button variant="secondary" onClick={cancel}>
              ביטול
            </Button>
          ) : null}
        </div>
        <p className="mt-2 text-sm text-muted">{PHOTO_REVIEW_SHORT}</p>
        {state.phase === 'added' ? <p className="mt-2 font-medium">נוסף לעגלה. אפשר להוסיף דיוקן נוסף.</p> : null}
      </div>
    </form>
  );
}
