import { useSyncExternalStore } from 'react';

interface Announcement {
  id: number;
  text: string;
}

let current: Announcement = { id: 0, text: '' };
const listeners = new Set<() => void>();

/** Reads `text` to screen readers. The delay lets a dialog that opens at the same time get its live region ready. */
export function announce(text: string) {
  setTimeout(() => {
    current = { id: current.id + 1, text };
    for (const listener of listeners) listener();
  }, 150);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const useAnnouncement = () => useSyncExternalStore(subscribe, () => current);
