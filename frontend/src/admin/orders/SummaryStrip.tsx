import type { Summary } from '@shira/shared';
import type { ReactNode } from 'react';
import { Ltr } from '../../ui/BidiText';
import { Money } from '../Money';

function Metric({ label, alert = false, children }: { label: string; alert?: boolean; children: ReactNode }) {
  return (
    <div className={`flex items-baseline gap-1.5 ${alert ? 'text-danger' : ''}`}>
      <dt className={alert ? 'font-semibold' : 'text-muted'}>{label}</dt>
      <dd className="font-bold">{children}</dd>
    </div>
  );
}

/** Four numbers that keep their place while loading. */
export function SummaryStrip({ summary }: { summary: Summary | null }) {
  const issues = summary?.openIssues ?? 0;
  const mails = summary?.failedEmails ?? 0;
  const count = (value: number | undefined) => <Ltr>{value ?? '–'}</Ltr>;
  return (
    <dl className="flex flex-wrap gap-x-8 gap-y-1">
      <Metric label="חדשות">{count(summary?.new)}</Metric>
      <Metric label="בעבודה">{count(summary?.inProgress)}</Metric>
      <Metric label="דורשות בדיקה" alert={issues + mails > 0}>
        {count(summary ? issues + mails : undefined)}
        {mails > 0 ? (
          <span className="ms-1.5 font-normal">
            {issues > 0 ? <>(תשלום: {count(issues)}, מיילים: {count(mails)})</> : '(מיילים שלא נשלחו)'}
          </span>
        ) : null}
      </Metric>
      <Metric label="הכנסות">
        {summary ? <Money ils={summary.paidRevenueIls} /> : count(undefined)}
        <span className="sr-only"> (בלי הזמנות שבוטלו)</span>
      </Metric>
    </dl>
  );
}
