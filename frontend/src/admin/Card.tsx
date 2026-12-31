import type { ComponentProps } from 'react';

/** One group of related things. The muted background around it does the separating, not lines. */
export const Card = ({ className = '', ...props }: ComponentProps<'section'>) => (
  <section className={`min-w-0 rounded-md border border-card-edge bg-surface p-5 sm:p-6 ${className}`} {...props} />
);
