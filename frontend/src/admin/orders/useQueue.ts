import type { OrderRow } from '@shira/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchOrders, type QueueFilters } from '../api';
import { useLoginRound, useSession } from '../session';

const SEARCH_DELAY_MS = 300;

interface Loaded {
  orders: OrderRow[];
  cursor: string | null;
  pages: number;
}

/** The filtered list. Only the newest request counts; an older answer that arrives late is dropped. */
export function useQueue(filters: QueueFilters) {
  const { guard } = useSession();
  const round = useLoginRound();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const pages = useRef(1);

  /** Loads `count` pages from the start, so a refresh does not shorten a list that was extended. */
  const load = useCallback(
    async (count: number) => {
      controller.current?.abort();
      const current = new AbortController();
      controller.current = current;
      try {
        const orders: OrderRow[] = [];
        let cursor: string | null = null;
        let done = 0;
        do {
          const page: Awaited<ReturnType<typeof fetchOrders>> = await guard(fetchOrders(filters, cursor, current.signal));
          orders.push(...page.orders);
          cursor = page.nextCursor;
          done += 1;
        } while (cursor && done < count);
        pages.current = count;
        setLoaded({ orders, cursor, pages: done });
        setFailed(false);
      } catch (error) {
        if (current.signal.aborted) return;
        console.error(error);
        setFailed(true);
      } finally {
        if (controller.current === current) setLoadingMore(false);
      }
    },
    [filters, guard],
  );

  const { q } = filters;
  const lastSearch = useRef(q);
  useEffect(() => {
    // Typing waits for a pause; everything else is immediate.
    const typing = lastSearch.current !== q;
    lastSearch.current = q;
    const timer = setTimeout(() => void load(1), typing ? SEARCH_DELAY_MS : 0);
    return () => clearTimeout(timer);
  }, [load, q, round]);

  useEffect(() => () => controller.current?.abort(), []);

  return {
    orders: loaded?.orders ?? null,
    failed,
    hasMore: loaded?.cursor != null,
    loadingMore,
    refresh: useCallback(() => load(pages.current), [load]),
    loadMore: () => {
      if (loadingMore) return;
      setLoadingMore(true);
      void load(pages.current + 1);
    },
  };
}
