import { useEffect, useRef } from 'react';
import { useLocation, useNavigate, type Location } from 'react-router';

/** What the site keeps in a history entry. */
export interface EntryState {
  /** The page drawn behind `/cart`. */
  background?: Location;
  overlay?: { name: string; id: string };
}

export const entryState = (location: Location) => (location.state ?? {}) as EntryState;

/** Goes back at most once per history entry, so a double tap on close cannot leave the page. */
export function useBackOnce() {
  const { key } = useLocation();
  const navigate = useNavigate();
  const left = useRef(false);
  useEffect(() => {
    left.current = false;
  }, [key]);

  return () => {
    if (left.current) return;
    left.current = true;
    void navigate(-1);
  };
}

/**
 * A dialog that lives in the browser history: opening adds an entry, and the Back button, Escape and the
 * close button all remove it. `id` says what the dialog is about, or is null when it is closed.
 */
export function useOverlay(name: string) {
  const location = useLocation();
  const navigate = useNavigate();
  const close = useBackOnce();
  const { overlay } = entryState(location);

  return {
    id: overlay?.name === name ? overlay.id : null,
    open: (id: string) => {
      const state: EntryState = { ...entryState(location), overlay: { name, id } };
      void navigate({ pathname: location.pathname, search: location.search }, { state });
    },
    close,
  };
}
