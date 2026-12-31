import { FULFILLMENT_LABELS, SETTABLE_STATUSES, type AdminOrder, type SetStatus } from '@shira/shared';
import { useState } from 'react';
import { ApiRequestError } from '../../api';
import { announce } from '../../ui/announcer';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { Banner } from '../../ui/feedback';
import { setStatus } from '../api';
import { adminMessage } from '../errors';
import { useSession } from '../session';
import { StatusMark } from './StatusMark';

type Target = SetStatus['to'];

const CONFIRM: Partial<Record<Target, { title: string; body: string; label: string }>> = {
  completed: { title: 'לסמן את ההזמנה כהושלמה?', body: 'סמנו רק אחרי שהלקוח אסף את הדיוקן.', label: 'ההזמנה הושלמה' },
  cancelled: {
    title: 'לבטל את ההזמנה?',
    body: 'הביטול לא מחזיר כסף ולא שולח הודעה ללקוח. את ההחזר מבצעים אצל חברת הסליקה.',
    label: 'לבטל את ההזמנה',
  },
};

export function StatusControl({ order, onChanged }: { order: AdminOrder; onChanged: () => void }) {
  const { guard } = useSession();
  const [asking, setAsking] = useState<Target | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  if (order.paymentStatus !== 'paid') {
    return <p className="text-muted">אפשר לשנות סטטוס רק בהזמנה ששולמה.</p>;
  }

  async function change(to: Target) {
    if (busy) return;
    setBusy(true);
    setFailure(null);
    try {
      await guard(setStatus(order.id, { from: order.fulfillmentStatus, to }));
      announce(`הסטטוס שונה: ${FULFILLMENT_LABELS[to]}`);
      onChanged();
    } catch (error) {
      setFailure(adminMessage(error, 'הסטטוס השתנה בינתיים בחלון אחר. המצב העדכני מוצג כאן.'));
      if (error instanceof ApiRequestError && error.code === 'CONFLICT') onChanged();
    } finally {
      setBusy(false);
    }
  }

  const question = asking && CONFIRM[asking];
  const pill = (status: Target, extra: string) => {
    const current = status === order.fulfillmentStatus;
    return (
      <button
        key={status}
        type="button"
        aria-pressed={current}
        aria-disabled={busy}
        onClick={() => {
          if (current || busy) return;
          if (CONFIRM[status]) setAsking(status);
          else void change(status);
        }}
        className={`min-h-11 rounded-full border px-3 aria-disabled:opacity-60 aria-pressed:font-bold aria-pressed:ring-1 ${extra}`}
      >
        <StatusMark status={status} />
      </button>
    );
  };
  return (
    <>
      <div role="group" aria-label="סטטוס ההזמנה" className="flex flex-wrap items-center gap-3">
        {SETTABLE_STATUSES.filter((status) => status !== 'cancelled').map((status) =>
          pill(status, 'border-control bg-surface hover:border-ink aria-pressed:border-ink aria-pressed:ring-ink'),
        )}
        {/* Not a step of the work, so it stands apart. */}
        <span className="flex max-sm:w-full sm:ms-auto">
          {pill('cancelled', 'border-transparent text-danger hover:border-danger aria-pressed:border-danger aria-pressed:ring-danger')}
        </span>
      </div>
      {failure ? (
        <div className="mt-3">
          <Banner>{failure}</Banner>
        </div>
      ) : null}
      <ConfirmDialog
        open={asking !== null}
        title={question?.title ?? ''}
        body={question?.body}
        confirmLabel={question?.label ?? ''}
        onConfirm={() => {
          const to = asking;
          setAsking(null);
          if (to) void change(to);
        }}
        onClose={() => setAsking(null)}
      />
    </>
  );
}
