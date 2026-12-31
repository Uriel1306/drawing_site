import type { AdminOrder } from '@shira/shared';
import type { ReactNode } from 'react';
import { BidiText } from '../../ui/BidiText';
import { Card } from '../Card';
import { Money } from '../Money';
import { DETAIL_ROW, QuietEmails, type Resend } from './EmailStatus';
import { HandledIssues } from './PaymentIssues';

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className={DETAIL_ROW}>
    <dt className="text-muted">{label}</dt>
    <dd className="break-words">{children}</dd>
  </div>
);

/** Needed now and then, so closed until asked for. From the order as it was made, never the current settings. */
export function MoreDetails({ order, resend }: { order: AdminOrder; resend: Resend }) {
  const { snapshot, receipt } = order;
  return (
    <Card className="py-2!">
      <details>
        <summary className="flex min-h-11 items-center font-semibold underline-offset-4 hover:underline">פרטים נוספים</summary>
        <dl className="pt-1 pb-3">
          <Row label="זמן הכנה">
            <BidiText>{snapshot.contact.turnaroundText}</BidiText>
          </Row>
          <Row label="מקום איסוף">
            <BidiText>{snapshot.pickupLocation}</BidiText>
          </Row>
          <Row label="דמות נוספת">
            <Money ils={snapshot.pricing.extraFigureFeeIls} />
          </Row>
          {receipt ? (
            <Row label="קבלה">
              {receipt.url ? (
                <a href={receipt.url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center underline underline-offset-4">
                  <bdi dir="ltr">{receipt.ref}</bdi>
                </a>
              ) : (
                <bdi dir="ltr">{receipt.ref}</bdi>
              )}
            </Row>
          ) : null}
          <QuietEmails order={order} resend={resend} />
        </dl>
        <HandledIssues order={order} />
      </details>
    </Card>
  );
}
