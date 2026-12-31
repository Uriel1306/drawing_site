import type { GalleryItem } from '@shira/shared';
import { useCallback, useEffect, useState } from 'react';
import { fetchGallery } from '../api';

interface GalleryState {
  /** Null while loading, or after a failure with nothing to show. */
  items: GalleryItem[] | null;
  failed: boolean;
}

/** Shown at once on the next page; every page still asks for the current list. */
let latest: GalleryItem[] | null = null;

export function useGallery(): GalleryState & { reload: () => void } {
  const [state, setState] = useState<GalleryState>({ items: latest, failed: false });

  const load = useCallback((signal?: AbortSignal) => {
    fetchGallery(signal).then(
      (items) => {
        latest = items;
        setState({ items, failed: false });
      },
      (error: unknown) => {
        if (signal?.aborted) return;
        console.error(error);
        // Only `reload` passes no signal. It follows a change, so the old list is wrong and must not be shown.
        if (!signal) latest = null;
        setState({ items: latest, failed: latest === null });
      },
    );
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const reload = useCallback(() => {
    setState((previous) => ({ ...previous, failed: false }));
    load();
  }, [load]);
  return { ...state, reload };
}
