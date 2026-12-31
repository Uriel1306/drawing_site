import { useSyncExternalStore } from 'react';
import { z } from 'zod';

export const TEXT_SIZES = ['normal', 'large', 'x-large'] as const;

const preferencesSchema = z.object({
  textSize: z.enum(TEXT_SIZES),
  contrast: z.boolean(),
  grayscale: z.boolean(),
  underlineLinks: z.boolean(),
  pauseMotion: z.boolean(),
});

export type Preferences = z.infer<typeof preferencesSchema>;

export const DEFAULT_PREFERENCES: Preferences = {
  textSize: 'normal',
  contrast: false,
  grayscale: false,
  underlineLinks: false,
  pauseMotion: false,
};

/** Anything unreadable means the defaults. */
export function parsePreferences(raw: string | null): Preferences {
  try {
    return preferencesSchema.parse(JSON.parse(raw ?? ''));
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

/** The attributes index.css reacts to; null means "remove". The inline script in index.html sets the same ones. */
export const preferenceAttributes = (preferences: Preferences): Record<`data-${string}`, string | null> => ({
  'data-text': preferences.textSize === 'normal' ? null : preferences.textSize,
  'data-contrast': preferences.contrast ? 'high' : null,
  'data-grayscale': preferences.grayscale ? 'on' : null,
  'data-links': preferences.underlineLinks ? 'underline' : null,
  'data-motion': preferences.pauseMotion ? 'paused' : null,
});

const STORAGE_KEY = 'shira.a11y';
const listeners = new Set<() => void>();
let current: Preferences | null = null;

function getPreferences(): Preferences {
  if (current) return current;
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    // Blocked storage: start from the defaults.
  }
  current = parsePreferences(raw);
  return current;
}

export function setPreferences(next: Preferences) {
  current = next;
  for (const [name, value] of Object.entries(preferenceAttributes(next))) {
    if (value === null) document.documentElement.removeAttribute(name);
    else document.documentElement.setAttribute(name, value);
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Blocked storage: the choice lasts until the page closes.
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const usePreferences = () => useSyncExternalStore(subscribe, getPreferences);

/** For movement started from code, which CSS cannot switch off. */
export const prefersCalm = () =>
  document.documentElement.dataset.motion === 'paused' || matchMedia('(prefers-reduced-motion: reduce)').matches;
