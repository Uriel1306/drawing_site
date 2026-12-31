import { MAX_SEARCH_LENGTH, PAYMENT_LABELS, type OrderRow } from '@shira/shared';
import type { Dispatch, SetStateAction } from 'react';
import { Link, useLocation, type Location } from 'react-router';
import { Ltr } from '../../ui/BidiText';
import { Button } from '../../ui/Button';
import { Banner, Skeleton } from '../../ui/feedback';
import type { QueueFilters } from '../api';
import { formatDay } from '../format';
import { Money } from '../Money';
import { StatusMark } from './StatusMark';

const FROM_LIST = { fromList: true };
/** Whether the history entry before this one is the list. Not so for an order opened from a link. */
export const cameFromList = (location: Location) => (location.state as Partial<typeof FROM_LIST> | null)?.fromList === true;

export const NO_FILTERS: QueueFilters = { q: '', view: 'active' };

const VIEWS: { view: QueueFilters['view']; label: string }[] = [
  { view: 'active', label: 'פעילות' },
  { view: 'issues', label: 'בעיות תשלום' },
  { view: 'all', label: 'הכול' },
];
const EMPTY: Record<QueueFilters['view'], string> = {
  active: 'אין הזמנות פעילות. הזמנה חדשה תופיע כאן מיד אחרי התשלום.',
  issues: 'אין תשלומים שצריך לבדוק.',
  all: 'עוד אין הזמנות.',
};

interface RowProps {
  order: OrderRow;
  selected: boolean;
  /** The first order opened adds a history entry and the next ones replace it, so Back always leads to the list. */
  replace: boolean;
  onOpen: () => void;
}

function Row({ order, selected, replace, onOpen }: RowProps) {
  const fromList = cameFromList(useLocation());
  const alerts = [order.openIssues > 0 && 'תשלום לבדיקה', order.failedEmails > 0 && 'מייל לא נשלח'].filter(Boolean);
  return (
    <li>
      <Link
        id={`order-${order.id}`}
        to={`/admin/orders/${order.id}`}
        replace={replace}
        state={replace ? (fromList ? FROM_LIST : null) : FROM_LIST}
        aria-current={selected ? 'true' : undefined}
        onClick={onOpen}
        className="block rounded-md border-s-4 border-transparent px-3 py-2.5 hover:bg-workspace aria-[current=true]:border-ink aria-[current=true]:bg-workspace"
      >
        <span className="flex items-baseline justify-between gap-3">
          <span className="min-w-0 truncate font-semibold">{order.customerName}</span>
          <Money ils={order.totalIls} />
        </span>
        {/* Two numbers side by side read in the wrong order in Hebrew, so they stand at opposite ends. */}
        <span className="flex items-baseline justify-between gap-3 text-sm text-muted">
          <span>
            {order.itemsCount === 1 ? (
              'דיוקן אחד'
            ) : (
              <>
                <Ltr>{order.itemsCount}</Ltr> דיוקנאות
              </>
            )}
          </span>
          <Ltr>{formatDay(order.createdAt)}</Ltr>
        </span>
        <span className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
          <span className="flex flex-wrap gap-x-2">
            {order.paymentStatus === 'paid' ? (
              <StatusMark status={order.fulfillmentStatus} />
            ) : alerts.length === 0 ? (
              <span className="text-muted">{PAYMENT_LABELS[order.paymentStatus]}</span>
            ) : null}
            {alerts.length > 0 ? <span className="font-semibold text-danger">{alerts.join(', ')}</span> : null}
          </span>
          <span className="text-muted">
            <Ltr>{order.orderNumber}</Ltr>
          </span>
        </span>
      </Link>
    </li>
  );
}

interface QueueProps {
  filters: QueueFilters;
  setFilters: Dispatch<SetStateAction<QueueFilters>>;
  /** Null while the first page loads. */
  orders: OrderRow[] | null;
  failed: boolean;
  hasMore: boolean;
  loadingMore: boolean;
  selectedId: string | undefined;
  onOpen: () => void;
  onLoadMore: () => void;
  onRetry: () => void;
}

/** Search and filters stay in place; only the list below them scrolls. */
export function Queue(props: QueueProps) {
  const { filters, setFilters, orders, failed, hasMore, loadingMore, selectedId, onOpen, onLoadMore, onRetry } = props;
  const searching = filters.q.trim() !== '';

  return (
    <>
      <form role="search" onSubmit={(event) => event.preventDefault()} className="shrink-0 px-4 pb-3">
        <label htmlFor="order-search" className="sr-only">
          חיפוש לפי מספר הזמנה, שם, טלפון או מייל
        </label>
        <input
          id="order-search"
          type="search"
          name="order-search"
          autoComplete="off"
          spellCheck={false}
          maxLength={MAX_SEARCH_LENGTH}
          placeholder="מספר הזמנה, שם או טלפון…"
          value={filters.q}
          onChange={(event) => setFilters((previous) => ({ ...previous, q: event.target.value }))}
          className="block min-h-11 w-full rounded-sm border border-control bg-surface px-3 text-base"
        />
        <div role="group" aria-label="אילו הזמנות להציג" className="mt-3 flex flex-wrap gap-1.5">
          {VIEWS.map(({ view, label }) => (
            <button
              key={view}
              type="button"
              aria-pressed={filters.view === view}
              onClick={() => setFilters((previous) => ({ ...previous, view }))}
              className="min-h-11 grow rounded-full border border-control px-2.5 hover:border-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:font-semibold aria-pressed:text-paper"
            >
              {label}
            </button>
          ))}
        </div>
      </form>

      {/* The padding keeps rows and their focus rings clear of the edge. */}
      <div className="min-h-0 p-2 pt-0 lg:overflow-y-auto lg:overscroll-contain">
        {failed ? (
          <div className="p-2">
            <Banner>
              <p>ההזמנות לא נטענו.</p>
              <Button variant="secondary" className="mt-3" onClick={onRetry}>
                ניסיון נוסף
              </Button>
            </Banner>
          </div>
        ) : !orders ? (
          <div aria-busy="true">
            {[0, 1, 2, 3, 4, 5].map((slot) => (
              <div key={slot} className="h-[5.35rem] px-3 py-2.5">
                <Skeleton className="h-full" />
              </div>
            ))}
          </div>
        ) : orders.length === 0 ? (
          <div className="grid gap-3 p-2 pb-4">
            <p>{searching ? 'לא נמצאו הזמנות מתאימות.' : EMPTY[filters.view]}</p>
            {searching && filters.view !== 'all' ? (
              <Button variant="secondary" onClick={() => setFilters((previous) => ({ ...previous, view: 'all' }))}>
                חיפוש בכל ההזמנות
              </Button>
            ) : null}
            {searching || filters.view !== NO_FILTERS.view ? (
              <Button variant="secondary" onClick={() => setFilters(NO_FILTERS)}>
                נקה חיפוש וסינון
              </Button>
            ) : null}
          </div>
        ) : (
          <>
            <ul className="grid grid-cols-1 gap-1">
              {orders.map((order) => (
                <Row
                  key={order.id}
                  order={order}
                  selected={order.id === selectedId}
                  replace={selectedId !== undefined}
                  onOpen={onOpen}
                />
              ))}
            </ul>
            {hasMore ? (
              <Button variant="secondary" className="mt-3 w-full" aria-disabled={loadingMore} onClick={onLoadMore}>
                {loadingMore ? 'טוענים…' : 'הזמנות קודמות'}
              </Button>
            ) : null}
          </>
        )}
      </div>
    </>
  );
}
