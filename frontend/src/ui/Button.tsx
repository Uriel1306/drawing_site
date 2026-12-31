import type { ComponentProps } from 'react';
import { Link, type LinkProps } from 'react-router';

const base =
  'inline-flex min-h-12 items-center justify-center rounded-sm px-6 text-base font-semibold transition-colors';
export const buttonStyles = {
  primary: `${base} bg-ink text-paper hover:bg-ink/85 aria-disabled:bg-disabled aria-disabled:text-muted`,
  secondary: `${base} border border-control text-ink hover:border-ink hover:bg-ink/5`,
};

type Variant = { variant?: keyof typeof buttonStyles };

/** Uses `aria-disabled` while blocked, so it stays focusable and can explain itself. */
export const Button = ({ variant = 'primary', className = '', type = 'button', ...props }: ComponentProps<'button'> & Variant) => (
  <button type={type} className={`${buttonStyles[variant]} ${className}`} {...props} />
);

export const ButtonLink = ({ variant = 'primary', className = '', ...props }: LinkProps & Variant) => (
  <Link className={`${buttonStyles[variant]} ${className}`} {...props} />
);

// Pixels, so four of them still fit a phone header at the largest text size.
export const iconButtonClass = 'inline-flex size-[44px] shrink-0 items-center justify-center rounded-sm hover:bg-ink/10';

export const IconButton = ({ label, className = '', ...props }: ComponentProps<'button'> & { label: string }) => (
  <button type="button" aria-label={label} className={`${iconButtonClass} disabled:opacity-40 ${className}`} {...props} />
);
