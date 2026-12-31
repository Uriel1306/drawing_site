import { MAX_ISSUE_NOTE_LENGTH, type AdminOrder, type PaymentIssue } from '@shira/shared';
import { useState } from 'react';
import { ApiRequestError } from '../../api';
import { announce } from '../../ui/announcer';
import { Ltr } from '../../ui/BidiText';
import { Button } from '../../ui/Button';
import { Banner } from '../../ui/feedback';
import { resolveIssue } from '../api';
import { Card } from '../Card';
import { adminMessage } from '../errors';
import { formatTime } from '../format';
import { Money } from '../Money';
import { useSession } from '../session';
import { ALERT } from './EmailStatus';

const REASONS: Record<string, string> = {
  wrong_amount: 'הסכום ששולם שונה מסכום ההזמנה.',
  late_payment: 'התשלום הגיע אחרי שההזמנה בוטלה.',
  second_payment: 'התקבל תשלום נוסף על הזמנה שכבר שולמה.',
  reused_reference: 'אותה אסמכתת תשלום כבר שייכת להזמנה אחרת.',
};

const reasonOf = (issue: PaymentIssue) => REASONS[issue.reason] ?? 'התשלום לא מתאים להזמנה.';

const Reference = ({ issue }: { issue: PaymentIssue }) => (
  <>
    התקבלו <Money ils={issue.amountIls} /> ב־<Ltr>{formatTime(issue.at)}</Ltr>. אסמכתה:{' '}
    <bdi dir="ltr" className="break-all">
      {issue.ref}
    </bdi>
  </>
);

interface PaymentIssuesProps {
  order: AdminOrder;
  notes: Record<string, string>;
  setNote: (ref: string, note: string) => void;
  onChanged: () => void;
}

/** Open issues, one line each until handled. The parent keeps the notes and guards them. */
export function OpenIssues({ order, notes, setNote, onChanged }: PaymentIssuesProps) {
  const { guard } = useSession();
  const [busy, setBusy] = useState(false);
  /** The issue whose note is being written. */
  const [editing, setEditing] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const open = order.issues.filter((issue) => issue.resolvedAt == null);

  async function resolve(issue: PaymentIssue) {
    if (busy) return;
    setBusy(true);
    setFailure(null);
    try {
      await guard(resolveIssue(order.id, issue.ref, notes[issue.ref] ?? ''));
      setNote(issue.ref, '');
      setEditing(null);
      announce('סומן כטופל');
      onChanged();
    } catch (error) {
      setFailure(adminMessage(error, 'זה כבר סומן כטופל. ההערה שכתבתם לא נשמרה.'));
      if (error instanceof ApiRequestError && error.code === 'CONFLICT') onChanged();
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {open.map((issue, index) => {
        const isEditing = editing === issue.ref;
        return (
          <Card key={issue.ref} aria-label="תשלום לבדיקה" className={ALERT}>
            <div className="flex flex-wrap items-center justify-between gap-x-6">
              <p>
                <span className="font-semibold text-danger">{reasonOf(issue)}</span> התקבלו <Money ils={issue.amountIls} />.
              </p>
              <button
                type="button"
                aria-expanded={isEditing}
                aria-controls={`issue-form-${index}`}
                onClick={() => {
                  if (isEditing) setNote(issue.ref, '');
                  setEditing(isEditing ? null : issue.ref);
                }}
                className="min-h-11 px-2 font-semibold underline underline-offset-4"
              >
                {isEditing ? 'ביטול' : 'סמן כטופל'}
              </button>
            </div>
            <div id={`issue-form-${index}`} hidden={!isEditing} className="pb-2">
              <p className="text-muted">
                <Reference issue={issue} />
                <br />
                בדקו מול חברת הסליקה אם צריך להחזיר כסף. הסימון לא מבצע החזר.
              </p>
              <label htmlFor={`issue-note-${index}`} className="mt-2 block font-semibold">
                מה נעשה? <span className="font-normal text-muted">(לא חובה)</span>
              </label>
              <textarea
                id={`issue-note-${index}`}
                rows={2}
                maxLength={MAX_ISSUE_NOTE_LENGTH}
                value={notes[issue.ref] ?? ''}
                onChange={(event) => setNote(issue.ref, event.target.value)}
                className="mt-1 block w-full rounded-sm border border-control bg-surface p-3 text-base"
              />
              <Button className="mt-2 min-h-11 px-4" aria-disabled={busy} onClick={() => void resolve(issue)}>
                {busy ? 'שומרים…' : 'שמירה כטופל'}
              </Button>
            </div>
          </Card>
        );
      })}
      {failure ? <Banner>{failure}</Banner> : null}
    </>
  );
}

/** The record of what was already dealt with. */
export const HandledIssues = ({ order }: { order: AdminOrder }) =>
  order.issues
    .filter((issue) => issue.resolvedAt != null)
    .map((issue) => (
      <div key={issue.ref} className="py-2">
        <p className="font-semibold">תשלום שטופל: {reasonOf(issue)}</p>
        <p>
          <Reference issue={issue} />
        </p>
        <p>
          טופל ב־<Ltr>{formatTime(issue.resolvedAt!)}</Ltr>
        </p>
        {issue.note ? <p className="break-words whitespace-pre-line text-muted">{issue.note}</p> : null}
      </div>
    ));
