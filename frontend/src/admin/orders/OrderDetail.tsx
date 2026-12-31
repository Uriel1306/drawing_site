import { PAYMENT_LABELS, type AdminOrder } from '@shira/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiRequestError } from '../../api';
import { announce } from '../../ui/announcer';
import { Ltr } from '../../ui/BidiText';
import { Button } from '../../ui/Button';
import { Banner, Skeleton } from '../../ui/feedback';
import { CopyIcon } from '../../ui/icons';
import { fetchOrder } from '../api';
import { Card } from '../Card';
import { formatTime } from '../format';
import { Money } from '../Money';
import { useLoginRound, useSession } from '../session';
import { UnsavedGuard } from '../UnsavedGuard';
import { ContactActions } from './ContactActions';
import { copyText } from './copy-text';
import { FailedEmails, useResend } from './EmailStatus';
import { MoreDetails } from './MoreDetails';
import { OpenIssues } from './PaymentIssues';
import { PortraitsCard } from './PortraitsCard';
import { StatusControl } from './StatusControl';
import { StatusMark } from './StatusMark';

/** Photo links work for 15 minutes; a page left open gets new ones before that. */
const REFRESH_MS = 10 * 60_000;
/** After a photo fails, new links are asked for at most this often. */
const RETRY_MS = 60_000;

const DetailSkeleton = () => (
  <div aria-busy="true" className="grid grid-cols-1 gap-4 sm:gap-6">
    <Card>
      <Skeleton className="h-9 w-72 max-w-full" />
      <Skeleton className="mt-4 h-11 w-full max-w-xl" />
    </Card>
    <Card>
      <div className="grid gap-6 sm:grid-cols-[20rem_minmax(0,1fr)]">
        <Skeleton className="aspect-square w-full" />
        <Skeleton className="h-32" />
      </div>
    </Card>
    <Card>
      <Skeleton className="h-26 w-full" />
    </Card>
  </div>
);

/** Copies the number for the payment company's site or a phone call. */
function CopyNumber({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <span className="inline-flex items-center">
      <Ltr>{text}</Ltr>
      <button
        type="button"
        aria-label="העתקת מספר ההזמנה"
        onClick={() =>
          void copyText(text).then((done) => {
            setCopied(done);
            announce(done ? 'מספר ההזמנה הועתק' : 'ההעתקה לא הצליחה. סמנו את המספר והעתיקו.');
          })
        }
        className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-sm text-muted hover:text-ink [&_svg]:size-4.5"
      >
        {copied ? <span className="px-2 text-sm">הועתק</span> : <CopyIcon />}
      </button>
    </span>
  );
}

function useOrder(id: string) {
  const { guard } = useSession();
  const round = useLoginRound();
  const [order, setOrder] = useState<AdminOrder | null>(null);
  const [failure, setFailure] = useState<'missing' | 'failed' | null>(null);
  const loadedAt = useRef(0);
  const controller = useRef<AbortController | null>(null);

  const reload = useCallback(() => {
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    loadedAt.current = Date.now();
    guard(fetchOrder(id, current.signal)).then(
      (loaded) => {
        setOrder(loaded);
        setFailure(null);
      },
      (error: unknown) => {
        if (current.signal.aborted) return;
        console.error(error);
        setFailure(error instanceof ApiRequestError && error.code === 'NOT_FOUND' ? 'missing' : 'failed');
      },
    );
  }, [guard, id]);

  useEffect(() => {
    reload();
    return () => controller.current?.abort();
  }, [reload, round]);

  useEffect(() => {
    const refreshIfOld = () => {
      if (document.visibilityState === 'visible' && Date.now() - loadedAt.current > REFRESH_MS) reload();
    };
    const timer = setInterval(refreshIfOld, RETRY_MS);
    document.addEventListener('visibilitychange', refreshIfOld);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshIfOld);
    };
  }, [reload]);

  const onStale = useCallback(() => {
    if (Date.now() - loadedAt.current > RETRY_MS) reload();
  }, [reload]);
  return { order, failure, reload, onStale };
}

interface OrderDetailProps {
  id: string;
  onBack: () => void;
  /** The list and the counts show this order too. */
  onChanged: () => void;
}

export function OrderDetail({ id, onBack, onChanged }: OrderDetailProps) {
  const { order, failure, reload, onStale } = useOrder(id);
  const resend = useResend(id, () => {
    reload();
    onChanged();
  });
  const [notes, setNotes] = useState<Record<string, string>>({});
  const heading = useRef<HTMLHeadingElement>(null);
  const loaded = order !== null;
  const orderNumber = order?.orderNumber;

  useEffect(() => {
    if (loaded) heading.current?.focus({ preventScroll: true });
  }, [loaded]);
  useEffect(() => {
    document.title = `${orderNumber ?? 'הזמנה'} | SHIRA BLACK & WHITE`;
  }, [orderNumber]);

  const changed = () => {
    reload();
    onChanged();
  };

  const back = (
    <Button variant="secondary" className="mb-4 min-h-11 px-4 lg:hidden" onClick={onBack}>
      חזרה לרשימה
    </Button>
  );
  if (!order) {
    return (
      <>
        {back}
        {failure === 'missing' ? (
          <Banner>ההזמנה הזאת לא נמצאה. ייתכן שהקישור לא שלם.</Banner>
        ) : failure ? (
          <Banner>
            <p>ההזמנה לא נטענה.</p>
            <Button variant="secondary" className="mt-3" onClick={reload}>
              ניסיון נוסף
            </Button>
          </Banner>
        ) : (
          <DetailSkeleton />
        )}
      </>
    );
  }

  const { customer } = order;
  return (
    <article aria-labelledby="order-title" className="grid grid-cols-1 gap-4 sm:gap-6">
      <Card aria-labelledby="order-title">
        {back}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
          <h2 id="order-title" ref={heading} tabIndex={-1} className="min-w-0 text-2xl font-bold break-words">
            {[customer.firstName, customer.lastName].filter(Boolean).join(' ')}
          </h2>
          <CopyNumber text={order.orderNumber} />
          <p className="flex flex-wrap items-center gap-x-5 sm:ms-auto">
            {order.fulfillmentStatus === 'new' && order.paymentStatus === 'paid' ? <StatusMark status="new" /> : null}
            <span className="text-muted">
              {order.paidAt === null ? (
                <>
                  {PAYMENT_LABELS[order.paymentStatus]}, נוצרה ב־<Ltr>{formatTime(order.createdAt)}</Ltr>
                </>
              ) : (
                <>
                  שולמה ב־<Ltr>{formatTime(order.paidAt)}</Ltr>
                </>
              )}
            </span>
            <span className="text-xl font-bold">
              <Money ils={order.totalIls} />
            </span>
          </p>
        </div>
        <div className="mt-3">
          <StatusControl order={order} onChanged={changed} />
        </div>
      </Card>
      {failure ? <Banner>העדכון האחרון לא נטען. מוצגים הפרטים הקודמים.</Banner> : null}
      <OpenIssues
        order={order}
        notes={notes}
        setNote={(ref, note) => setNotes((previous) => ({ ...previous, [ref]: note }))}
        onChanged={changed}
      />
      <FailedEmails order={order} resend={resend} />
      <PortraitsCard order={order} onStale={onStale} />
      <ContactActions key={`${order.paymentStatus}-${order.fulfillmentStatus}`} order={order} />
      <MoreDetails order={order} resend={resend} />
      <UnsavedGuard when={Object.values(notes).some((note) => note.trim() !== '')} />
    </article>
  );
}
