import { useSyncExternalStore } from 'react';

export type Theme = 'light' | 'dark';

// The inline script in index.html reads the same key and sets the first value.
const STORAGE_KEY = 'shira.theme';
const PAPER: Record<Theme, string> = { light: '#FAFAFA', dark: '#111111' };

const listeners = new Set<() => void>();
const current = (): Theme => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

function apply(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector<HTMLMetaElement>('meta[name=theme-color]')!.content = PAPER[theme];
  for (const listener of listeners) listener();
}

function savedTheme(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

/** Only an explicit choice is saved; until then the site follows the device. */
export function toggleTheme() {
  const next: Theme = current() === 'dark' ? 'light' : 'dark';
  apply(next);
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Blocked storage: the choice lasts until the page closes.
  }
}

matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (event) => {
  if (!savedTheme()) apply(event.matches ? 'dark' : 'light');
});

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const useTheme = () => useSyncExternalStore(subscribe, current);
