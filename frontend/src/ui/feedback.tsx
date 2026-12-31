import type { ReactNode } from 'react';
import { AlertIcon } from './icons';

/** An input error, shown next to its field. Point the field's `aria-describedby` at `id`. */
export const FieldError = ({ id, children }: { id: string; children: ReactNode }) => (
  <p id={id} role="alert" className="mt-2 flex items-start gap-2 font-medium text-danger">
    <AlertIcon />
    <span>{children}</span>
  </p>
);

/** A general or system message. `alert` interrupts a screen reader; a notice does not. */
export const Banner = ({ tone = 'alert', children }: { tone?: 'alert' | 'notice'; children: ReactNode }) => (
  <div
    role={tone === 'alert' ? 'alert' : 'status'}
    className={`rounded-sm border p-4 ${tone === 'alert' ? 'border-danger' : 'border-control'}`}
  >
    {children}
  </div>
);

/** Reserves the space of content that is still loading. */
export const Skeleton = ({ className = '' }: { className?: string }) => (
  <div aria-hidden="true" className={`hatch animate-pulse rounded-sm ${className}`} />
);
