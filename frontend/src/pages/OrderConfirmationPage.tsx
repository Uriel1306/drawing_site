import type { OrderStatus } from '@shira/shared';
import { useEffect, useState } from 'react';
import { fetchOrderStatus } from '../api';
import { PaymentIssue } from '../checkout/PaymentIssue';
import { openOrderStore, settlePaid } from '../checkout/useOpenOrder';
import { waitForPayment, type PaymentCheck } from '../checkout/wait-for-payment';
import { useSiteConfig } from '../config/SiteConfigProvider';
import { ContactLine } from '../content/ContactLine';
import { Page } from '../layout/Page';
import { announce } from '../ui/announcer';
import { BidiText, Ltr, Price } from '../ui/BidiText';
import { Button, ButtonLink } from '../ui/Button';
import { Skeleton } from '../ui/feedback';

const HEADINGS: Record<PaymentCheck['kind'] | 'checking', string> = {
  checking: 'בודקים את התשלום…',
  paid: 'תודה, ההזמנה התקבלה',
  attention: 'התשלום דורש בדיקה',
  cancelled: 'ההזמנה הזו כבר לא פעילה',
  'not-found': 'לא מצאנו את ההזמנה',
  waiting: 'עוד לא קיבלנו אישור על התשלום',
};

/** The return address carries the id after `#`, which works even when the browser blocks storage. */
const readOrderId = () => window.location.hash.slice(1) || (openOrderStore.load()?.orderId ?? null);

function Receipt({ receiptRef, receiptUrl }: Pick<OrderStatus, 'receiptRef' | 'receiptUrl'>) {
  if (!receiptRef) return null;
  const isSafe = receiptUrl?.startsWith('https://');
  return (
    <div className="flex justify-between gap-4 border-b border-hairline py-3">
      <dt>קבלה</dt>
      <dd>
        {receiptUrl && isSafe ? (
          <a href={receiptUrl} target="_blank" rel="noreferrer" className="underline underline-offset-4">
            <Ltr>{receiptRef}</Ltr>
          </a>
        ) : (
          <Ltr>{receiptRef}</Ltr>
        )}
      </dd>
    </div>
  );
}

function Paid({ status }: { status: OrderStatus }) {
  const { config } = useSiteConfig();
  return (
    <>
      <dl className="max-w-md">
        <div className="flex justify-between gap-4 border-b border-hairline py-3">
          <dt>מספר הזמנה</dt>
          <dd className="font-bold">
            <Ltr>{status.orderNumber}</Ltr>
          </dd>
        </div>
        <div className="flex justify-between gap-4 border-b border-hairline py-3">
          <dt>סה״כ שולם</dt>
          <dd>
            <Price ils={status.totalIls} />
          </dd>
        </div>
        <Receipt {...status} />
      </dl>
      <p className="mt-6 max-w-xl">
        אישור נשלח אליכם במייל. עכשיו אבדוק את התמונות, ואם משהו לא ברור מספיק לציור אצור איתכם קשר.
        {config ? (
          <>
            {' '}
            זמן ההכנה הוא <BidiText>{config.contact.turnaroundText}</BidiText>, ואעדכן אתכם כשאפשר לבוא לאסוף. מקום
            האיסוף: <BidiText>{config.pickupLocation}</BidiText>.
          </>
        ) : null}
      </p>
      <ButtonLink to="/" variant="secondary" className="mt-6">
        לדף הבית
      </ButtonLink>
    </>
  );
}

export function OrderConfirmationPage() {
  const [orderId] = useState(readOrderId);
  const [check, setCheck] = useState<PaymentCheck | null>(orderId ? null : { kind: 'not-found' });
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (!orderId) return;
    const controller = new AbortController();
    waitForPayment(orderId, { fetchStatus: fetchOrderStatus, signal: controller.signal }).then(
      (result) => {
        if (controller.signal.aborted) return;
        // Only a paid order touches the cart. In every other case it stays exactly as it was.
        if (result.kind === 'paid') settlePaid(orderId);
        setCheck(result);
        announce(HEADINGS[result.kind]);
      },
      () => {
        // The page was left.
      },
    );
    return () => controller.abort();
  }, [orderId, round]);

  const kind = check?.kind ?? 'checking';
  return (
    <Page title="אישור הזמנה" heading={HEADINGS[kind]}>
      {!check ? (
        <div role="status" className="max-w-md">
          <p className="mb-4 text-muted">זה לוקח בדרך כלל כמה שניות. אפשר להישאר בעמוד.</p>
          <Skeleton className="h-32" />
        </div>
      ) : check.kind === 'paid' ? (
        <Paid status={check.status} />
      ) : check.kind === 'attention' ? (
        <PaymentIssue status={check.status} />
      ) : check.kind === 'waiting' ? (
        <div className="max-w-xl">
          <p>
            אם שילמתם, האישור עשוי להתעכב כמה דקות. אל תשלמו שוב לפני שבדקתם. העגלה שלכם נשמרה.
            {check.status ? (
              <>
                {' '}
                מספר ההזמנה: <Ltr>{check.status.orderNumber}</Ltr>.
              </>
            ) : null}
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button
              onClick={() => {
                setCheck(null);
                setRound((count) => count + 1);
              }}
            >
              בדיקה מחדש
            </Button>
            <ButtonLink to="/checkout" variant="secondary">
              לא שילמתי, חזרה לתשלום
            </ButtonLink>
          </div>
          <p className="mt-6 text-muted">
            משהו לא ברור? אפשר לפנות אליי <ContactLine />.
          </p>
        </div>
      ) : (
        <div className="max-w-xl">
          <p>
            {check.kind === 'cancelled'
              ? 'כנראה שיניתם את העגלה ונפתחה הזמנה חדשה במקומה. לא בוצע חיוב על ההזמנה הזו.'
              : 'ייתכן שהקישור ישן. אם שילמתם, האישור נשלח אליכם במייל.'}
          </p>
          <ButtonLink to="/cart" className="mt-6">
            לעגלה
          </ButtonLink>
        </div>
      )}
    </Page>
  );
}
