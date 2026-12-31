import { customerSchema, type SiteConfig } from '@shira/shared';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router';
import { createOrder } from '../api';
import type { CartItem } from '../cart/schema';
import { PHOTO_REVIEW_SHORT } from '../content/photo-review';
import { announce } from '../ui/announcer';
import { BidiText, Ltr, Price } from '../ui/BidiText';
import { Button, ButtonLink } from '../ui/Button';
import { Banner, FieldError } from '../ui/feedback';
import { TextField } from '../ui/TextField';
import { useWaiting } from '../ui/useWaiting';
import { toCheckoutError, type CheckoutError } from './errors';
import { checkOpenOrder, openOrderStore } from './useOpenOrder';

const FIELDS = ['firstName', 'lastName', 'phone', 'email'] as const;
type Field = (typeof FIELDS)[number] | 'terms';

const MESSAGES: Record<Field, string> = {
  firstName: 'כתבו שם פרטי, עד 50 תווים.',
  lastName: 'שם המשפחה ארוך מדי, עד 50 תווים.',
  phone: 'כתבו מספר נייד ישראלי, למשל 052-1234567.',
  email: 'כתבו כתובת מייל תקינה, למשל name@example.com.',
  terms: 'כדי להמשיך צריך לאשר את התקנון.',
};

interface CheckoutFormProps {
  config: SiteConfig;
  items: CartItem[];
  total: number;
  /** Loads the current prices again. */
  onPriceChanged: () => void;
}

export function CheckoutForm({ config, items, total, onPriceChanged }: CheckoutFormProps) {
  // Personal details live only here; they are never written to the browser's storage.
  const [values, setValues] = useState({ firstName: '', lastName: '', phone: '', email: '' });
  const location = useLocation();
  const [accepted, setAccepted] = useState(false);
  const [invalid, setInvalid] = useState<Partial<Record<Field, boolean>>>({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<CheckoutError | null>(null);
  /** The total the customer agreed to before the price changed. */
  const [oldTotal, setOldTotal] = useState<number | null>(null);
  // A ref, because two taps can arrive before React renders the busy state.
  const sending = useRef(false);
  const waiting = useWaiting(failure?.kind === 'system' ? failure.retryAt : undefined);

  // Back from the payment page may restore this page exactly as it was left, still locked.
  useEffect(() => {
    const unlock = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      sending.current = false;
      setBusy(false);
      void checkOpenOrder();
    };
    window.addEventListener('pageshow', unlock);
    return () => window.removeEventListener('pageshow', unlock);
  }, []);

  function validate(): Field | null {
    const parsed = customerSchema.safeParse(values);
    const failed = new Set<PropertyKey | undefined>(parsed.success ? [] : parsed.error.issues.map((issue) => issue.path[0]));
    const next: Partial<Record<Field, boolean>> = { terms: !accepted };
    for (const field of FIELDS) next[field] = failed.has(field);
    setInvalid(next);
    return ([...FIELDS, 'terms'] as const).find((field) => next[field]) ?? null;
  }

  async function pay(event: FormEvent) {
    event.preventDefault();
    if (sending.current || waiting) return;
    const first = validate();
    if (first) {
      document.getElementById(first)?.focus();
      return;
    }

    sending.current = true;
    setBusy(true);
    setFailure(null);
    announce('פותחים את דף התשלום…');
    try {
      const order = await createOrder({
        customer: values,
        acceptedTerms: true,
        expectedTotalIls: total,
        items: items.map(({ objectKeys, sizeId, frame, selectedFiguresCount, notes }) => ({
          objectKeys,
          sizeId,
          frame,
          selectedFiguresCount,
          notes,
        })),
      });
      openOrderStore.save({ orderId: order.orderId, itemKeys: items.map((item) => item.objectKeys.raw) });
      // Stays locked: the page is about to be left.
      window.location.assign(order.paymentUrl);
    } catch (error) {
      console.error(error);
      const next = toCheckoutError(error, Math.floor(Date.now() / 1000));
      setFailure(next);
      if (next.kind === 'price') {
        setOldTotal(total);
        onPriceChanged();
      }
      // The items may belong to an order that was paid in the meantime.
      if (next.kind === 'items') void checkOpenOrder();
      sending.current = false;
      setBusy(false);
    }
  }

  const field = (name: (typeof FIELDS)[number]) => ({
    id: name,
    name,
    value: values[name],
    error: invalid[name] ? MESSAGES[name] : null,
    onChange: (event: { target: { value: string } }) => {
      setValues((previous) => ({ ...previous, [name]: event.target.value }));
      setInvalid((previous) => ({ ...previous, [name]: false }));
    },
  });

  return (
    <form noValidate onSubmit={(event) => void pay(event)} className="grid gap-6">
      <fieldset disabled={busy} className="grid gap-6 disabled:opacity-60">
        <legend className="mb-4 text-2xl font-bold">הפרטים שלכם</legend>
        <div className="grid gap-6 sm:grid-cols-2">
          <TextField {...field('firstName')} label="שם פרטי" autoComplete="given-name" />
          <TextField {...field('lastName')} label="שם משפחה" optional autoComplete="family-name" />
        </div>
        <TextField {...field('phone')} label="טלפון נייד" type="tel" inputMode="tel" autoComplete="tel" dir="ltr" />
        <TextField
          {...field('email')}
          label="מייל"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          dir="ltr"
        />
        <div>
          <label className="flex min-h-12 cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              id="terms"
              name="terms"
              checked={accepted}
              aria-invalid={invalid.terms ? true : undefined}
              aria-describedby={invalid.terms ? 'terms-error' : undefined}
              onChange={(event) => {
                setAccepted(event.target.checked);
                setInvalid((previous) => ({ ...previous, terms: false }));
              }}
              className="size-6 shrink-0 accent-ink"
            />
            קראתי את התקנון ואת מדיניות הפרטיות, והם מקובלים עליי
          </label>
          {invalid.terms ? <FieldError id="terms-error">{MESSAGES.terms}</FieldError> : null}
          {/* New tabs, so the details typed here are not lost. */}
          <p className="flex flex-wrap gap-x-6">
            <Link to="/terms" target="_blank" className="inline-flex min-h-11 items-center underline underline-offset-4">
              לתקנון (נפתח בכרטיסייה חדשה)
            </Link>
            <Link to="/privacy" target="_blank" className="inline-flex min-h-11 items-center underline underline-offset-4">
              למדיניות הפרטיות (נפתחת בכרטיסייה חדשה)
            </Link>
          </p>
        </div>
      </fieldset>

      {failure?.kind === 'price' ? (
        <Banner>
          {oldTotal !== null && oldTotal !== total ? (
            <p>
              המחיר התעדכן בזמן שמילאתם את הפרטים: במקום <Price ils={oldTotal} />, הסכום הוא <Price ils={total} />. אם זה
              בסדר מבחינתכם, לחצו שוב.
            </p>
          ) : (
            <p>המחיר התעדכן. טוענים את הסכום החדש…</p>
          )}
        </Banner>
      ) : failure?.kind === 'items' ? (
        <Banner>
          <p>{failure.message}</p>
          <p>
            מדובר בדיוקנאות במקום: <Ltr>{failure.items.map((index) => index + 1).join(', ')}</Ltr>
          </p>
          <ButtonLink to="/cart" state={{ background: location }} variant="secondary" className="mt-3">
            לעגלה
          </ButtonLink>
        </Banner>
      ) : failure ? (
        <Banner>{failure.message}</Banner>
      ) : null}

      <div>
        <Button type="submit" aria-disabled={busy || waiting} className="min-h-14 w-full text-lg">
          {busy ? (
            'פותחים את דף התשלום…'
          ) : (
            <span>
              לתשלום של <Price ils={total} />
            </span>
          )}
        </Button>
        <p className="mt-3 text-muted">
          התשלום מתבצע בדף מאובטח של חברת הסליקה, ופרטי הכרטיס לא עוברים דרך האתר. {PHOTO_REVIEW_SHORT}
        </p>
        <p className="mt-1 text-muted">
          איסוף עצמי: <BidiText>{config.pickupLocation}</BidiText>. זמן הכנה: <BidiText>{config.contact.turnaroundText}</BidiText>.
        </p>
      </div>
    </form>
  );
}
