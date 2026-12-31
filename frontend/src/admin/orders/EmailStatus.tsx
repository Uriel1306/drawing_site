import type { AdminOrder, OrderEmail } from '@shira/shared';
import { useState } from 'react';
import { ApiRequestError } from '../../api';
import { announce } from '../../ui/announcer';
import { Ltr } from '../../ui/BidiText';
import { Button } from '../../ui/Button';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { Banner } from '../../ui/feedback';
import { resendEmail } from '../api';
import { Card } from '../Card';
import { adminMessage } from '../errors';
import { formatTime } from '../format';
import { useSession } from '../session';

/** An alert card: slimmer than the others, with a red edge. */
export const ALERT = 'border-danger! px-6! py-2!';

/** A label and its value, one per line. */
export const DETAIL_ROW = 'grid min-h-11 items-center gap-x-4 sm:grid-cols-[10rem_minmax(0,1fr)]';

type Recipient = OrderEmail['recipient'];
const NAMES: Record<Recipient, string> = { customer: 'ללקוח', artist: 'לסטודיו' };

/** Sending again, shared by the alert about failed mails and the quiet line about the others. */
export function useResend(orderId: string, onChanged: () => void) {
  const { guard } = useSession();
  const [busy, setBusy] = useState<Recipient | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  async function send(email: OrderEmail) {
    if (busy || email.sending) return;
    setBusy(email.recipient);
    setFailure(null);
    try {
      const { email: result } = await guard(resendEmail(orderId, email));
      if (result.status === 'sent') announce(`המייל ${NAMES[email.recipient]} נשלח`);
      else setFailure(`המייל ${NAMES[email.recipient]} שוב לא נשלח. אפשר לנסות מאוחר יותר, או לפנות ללקוח בטלפון.`);
      onChanged();
    } catch (error) {
      setFailure(adminMessage(error, 'המייל כבר נשלח או נשלח ברגע זה. המצב העדכני מוצג כאן.'));
      if (error instanceof ApiRequestError && error.code === 'CONFLICT') onChanged();
    } finally {
      setBusy(null);
    }
  }
  return { busy, failure, send };
}
export type Resend = ReturnType<typeof useResend>;

/** Only what needs attention: mails that did not go out, and what came of the last attempt. */
export function FailedEmails({ order, resend }: { order: AdminOrder; resend: Resend }) {
  return (
    <>
      {order.emails
        .filter((email) => email.status === 'failed')
        .map((email) => (
          <Card key={email.recipient} aria-label={`מייל ${NAMES[email.recipient]} שלא נשלח`} className={ALERT}>
            <div className="flex flex-wrap items-center justify-between gap-x-6">
              <p>
                <span className="font-semibold text-danger">המייל {NAMES[email.recipient]} לא נשלח.</span>{' '}
                <bdi dir="ltr" className="break-all">
                  {email.to}
                </bdi>
              </p>
              <Button className="min-h-11 px-4" aria-disabled={resend.busy !== null || email.sending} onClick={() => void resend.send(email)}>
                {resend.busy === email.recipient || email.sending ? 'שולחים…' : 'שלח מייל מחדש'}
              </Button>
            </div>
            {email.lastError ? (
              <details className="text-sm text-muted">
                <summary className="flex min-h-11 items-center underline underline-offset-4">פרטי השגיאה</summary>
                <bdi dir="ltr" className="break-all">
                  {email.lastError}
                </bdi>
              </details>
            ) : null}
          </Card>
        ))}
      {resend.failure ? <Banner>{resend.failure}</Banner> : null}
    </>
  );
}

/** Mails that are fine, as rows of the closed details. */
export function QuietEmails({ order, resend }: { order: AdminOrder; resend: Resend }) {
  const [asking, setAsking] = useState<OrderEmail | null>(null);
  return (
    <>
      {order.emails
        .filter((email) => email.status !== 'failed')
        .map((email) => (
          <div key={email.recipient} className={DETAIL_ROW}>
            <dt className="text-muted">מייל {NAMES[email.recipient]}</dt>
            <dd className="flex flex-wrap items-center gap-x-4">
              {email.sending || resend.busy === email.recipient ? (
                'נשלח ברגע זה…'
              ) : email.sentAt === null ? (
                'ממתין לשליחה'
              ) : (
                <>
                  <span>
                    נשלח ב־<Ltr>{formatTime(email.sentAt)}</Ltr>
                  </span>
                  <button
                    type="button"
                    aria-label={`שלח מייל מחדש ${NAMES[email.recipient]}`}
                    onClick={() => setAsking(email)}
                    className="min-h-11 text-muted underline underline-offset-4 hover:text-ink"
                  >
                    שלח מייל מחדש
                  </button>
                </>
              )}
            </dd>
          </div>
        ))}
      <ConfirmDialog
        open={asking !== null}
        title="לשלוח את המייל שוב?"
        body={asking ? <>המייל {NAMES[asking.recipient]} כבר נשלח. הוא יישלח פעם נוספת לכתובת <bdi dir="ltr">{asking.to}</bdi>.</> : null}
        confirmLabel="לשלוח שוב"
        onConfirm={() => {
          const email = asking;
          setAsking(null);
          if (email) void resend.send(email);
        }}
        onClose={() => setAsking(null)}
      />
    </>
  );
}
