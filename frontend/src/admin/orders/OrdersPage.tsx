import type { Summary } from '@shira/shared';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { browserStorage } from '../../cart/storage';
import { announce } from '../../ui/announcer';
import { Ltr } from '../../ui/BidiText';
import { IconButton } from '../../ui/Button';
import { Banner } from '../../ui/feedback';
import { NextIcon, PreviousIcon } from '../../ui/icons';
import { exportOrders, fetchSummary, type QueueFilters } from '../api';
import { Card } from '../Card';
import { adminMessage } from '../errors';
import { useLoginRound, useSession } from '../session';
import { OrderDetail } from './OrderDetail';
import { cameFromList, NO_FILTERS, Queue } from './Queue';
import { loadCollapsed, saveCollapsed } from './sidebar';
import { SummaryStrip } from './SummaryStrip';
import { useQueue } from './useQueue';

const quietButton =
  'min-h-11 rounded-sm px-3 font-semibold underline-offset-4 hover:bg-ink/10 hover:underline aria-disabled:text-muted';

function saveFile(file: Blob, name: string) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // Some browsers read the file only after the click has returned.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function useSummary() {
  const { guard } = useSession();
  const round = useLoginRound();
  const [summary, setSummary] = useState<Summary | null>(null);
  const refresh = useCallback(() => {
    guard(fetchSummary()).then(setSummary, (error: unknown) => console.error(error));
  }, [guard]);
  useEffect(refresh, [refresh, round]);
  return { summary, refresh };
}

export function OrdersPage() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { guard } = useSession();
  const [filters, setFilters] = useState<QueueFilters>(NO_FILTERS);
  const queue = useQueue(filters);
  const { summary, refresh: refreshSummary } = useSummary();
  const [collapsed, setCollapsed] = useState(() => loadCollapsed(browserStorage()));
  const [notice, setNotice] = useState<{ tone: 'alert' | 'notice'; text: string } | null>(null);
  const [exporting, setExporting] = useState(false);

  const refreshQueue = queue.refresh;
  const refresh = useCallback(() => {
    refreshSummary();
    void refreshQueue();
  }, [refreshSummary, refreshQueue]);

  // New orders arrive while the tab is in the background.
  useEffect(() => {
    const onShow = () => document.visibilityState === 'visible' && refresh();
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, [refresh]);

  useEffect(() => {
    if (!id) document.title = 'הזמנות | SHIRA BLACK & WHITE';
  }, [id]);

  // Without room for two columns, the order replaces the list, so the list's position has to be put back by hand.
  const listScroll = useRef(0);
  const previousId = useRef(id);
  useLayoutEffect(() => {
    const before = previousId.current;
    previousId.current = id;
    if (before === id) return;
    window.scrollTo(0, id ? 0 : listScroll.current);
    if (!id && before) document.getElementById(`order-${before}`)?.focus({ preventScroll: true });
  }, [id]);

  function backToList() {
    if (cameFromList(location)) void navigate(-1);
    else void navigate('/admin/orders', { replace: true });
  }

  async function exportCsv() {
    if (exporting) return;
    setExporting(true);
    setNotice(null);
    try {
      const { file, truncated } = await guard(exportOrders(filters));
      saveFile(file, `orders-${new Date().toISOString().slice(0, 10)}.csv`);
      if (truncated) setNotice({ tone: 'notice', text: 'בקובץ מופיעות 2,000 ההזמנות האחרונות בלבד. סננו כדי לייצא הזמנות ישנות יותר.' });
      else announce('הקובץ ירד');
    } catch (error) {
      setNotice({ tone: 'alert', text: adminMessage(error) });
    } finally {
      setExporting(false);
    }
  }

  function toggle() {
    setCollapsed(!collapsed);
    saveCollapsed(browserStorage(), !collapsed);
  }

  const waiting = summary?.new ?? 0;
  return (
    <main id="main" className="min-h-dvh bg-workspace">
      <div className="mx-auto max-w-[100rem] px-4 pb-8 sm:px-6">
        <div className={`flex-wrap items-center justify-between gap-x-8 gap-y-2 py-1.5 ${id ? 'hidden lg:flex' : 'flex'}`}>
          <SummaryStrip summary={summary} />
          <div className="-mx-3 flex gap-1">
            <button type="button" className={quietButton} onClick={refresh}>
              רענון
            </button>
            <button type="button" className={quietButton} aria-disabled={exporting} onClick={() => void exportCsv()}>
              {exporting ? 'מכינים קובץ…' : 'ייצוא ל־Excel'}
            </button>
          </div>
        </div>
        {notice ? (
          <div className="pb-4">
            <Banner tone={notice.tone}>{notice.text}</Banner>
          </div>
        ) : null}

        <div
          className={`lg:grid lg:items-start lg:gap-6 ${collapsed ? 'lg:grid-cols-[4rem_minmax(0,1fr)]' : 'lg:grid-cols-[18rem_minmax(0,1fr)] xl:grid-cols-[20rem_minmax(0,1fr)]'}`}
        >
          {/*
            Sticks 5.5rem from the top: the page header and a gap. Before scrolling it starts lower, under the strip
            of numbers, so its height leaves room for that (7.75rem) and for a gap below (1.5rem). Its last rows and
            its scrollbar are then inside the window in both positions.
          */}
          <section
            aria-labelledby="queue-title"
            className={`min-w-0 flex-col rounded-md border border-card-edge bg-surface lg:sticky lg:top-22 lg:flex lg:max-h-[calc(100dvh-7.75rem-1.5rem)] ${id ? 'hidden' : 'flex'}`}
          >
            <div className={`flex shrink-0 items-center gap-2 p-4 pb-2 ${collapsed ? 'lg:flex-col lg:px-2 lg:pb-4' : ''}`}>
              <h1 id="queue-title" className={`text-xl font-bold ${collapsed ? 'lg:sr-only' : ''}`}>
                הזמנות
              </h1>
              {/* The strip above has the same number; this one stays when the list is hidden. */}
              {collapsed && waiting > 0 ? (
                <span className="order-last hidden h-7 min-w-7 items-center justify-center rounded-full bg-ink px-1.5 text-sm font-bold text-paper lg:inline-flex">
                  <Ltr>{waiting}</Ltr>
                  <span className="sr-only"> חדשות</span>
                </span>
              ) : null}
              <IconButton
                label={collapsed ? 'הצגת רשימת ההזמנות' : 'הסתרת רשימת ההזמנות'}
                aria-expanded={!collapsed}
                aria-controls="order-queue"
                onClick={toggle}
                className={`max-lg:hidden ${collapsed ? '' : 'ms-auto'}`}
              >
                {collapsed ? <NextIcon /> : <PreviousIcon />}
              </IconButton>
            </div>
            <div id="order-queue" className={`min-h-0 flex-col ${collapsed ? 'flex lg:hidden' : 'flex'}`}>
              <Queue
                {...queue}
                filters={filters}
                setFilters={setFilters}
                selectedId={id}
                onOpen={() => {
                  listScroll.current = window.scrollY;
                }}
                onLoadMore={queue.loadMore}
                onRetry={refresh}
              />
            </div>
          </section>
          <div className={`min-w-0 ${id ? 'max-lg:pt-4' : 'max-lg:hidden'}`}>
            {id ? (
              <OrderDetail key={id} id={id} onBack={backToList} onChanged={refresh} />
            ) : (
              <Card>
                <p className="py-16 text-center text-lg text-muted">בחרו הזמנה מהרשימה כדי לראות את התמונות והפרטים.</p>
              </Card>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
