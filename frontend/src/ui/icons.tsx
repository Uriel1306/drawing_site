import type { ReactNode } from 'react';

const Icon = ({ children }: { children: ReactNode }) => (
  <svg
    viewBox="0 0 24 24"
    width="24"
    height="24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
);

export const CloseIcon = () => <Icon><path d="M6 6l12 12M18 6L6 18" /></Icon>;
export const MenuIcon = () => <Icon><path d="M4 7h16M4 12h16M4 17h16" /></Icon>;
export const CartIcon = () => <Icon><path d="M6 8h12l1 12H5L6 8zM9 8V6a3 3 0 0 1 6 0v2" /></Icon>;
export const SunIcon = () => (
  <Icon>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4" />
  </Icon>
);
export const MoonIcon = () => <Icon><path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z" /></Icon>;
export const PlusIcon = () => <Icon><path d="M12 5v14M5 12h14" /></Icon>;
export const MinusIcon = () => <Icon><path d="M5 12h14" /></Icon>;
/** Reading runs from right to left, so "next" points left. */
export const NextIcon = () => <Icon><path d="M15 5l-7 7 7 7" /></Icon>;
export const PreviousIcon = () => <Icon><path d="M9 5l7 7-7 7" /></Icon>;
export const AccessibilityIcon = () => (
  <Icon>
    <circle cx="12" cy="12" r="9.5" />
    <circle cx="12" cy="7.2" r="1" />
    <path d="M7 10.2l5 .9 5-.9M12 11.1v3.2M12 14.3l-2.2 4M12 14.3l2.2 4" />
  </Icon>
);
export const AlertIcon = () => <Icon><circle cx="12" cy="12" r="9" /><path d="M12 7.5v5.5M12 16.5v.01" /></Icon>;
export const PhoneIcon = () => <Icon><path d="M6.5 3.5h3l1.5 4-2 1.5a11 11 0 0 0 6 6l1.5-2 4 1.5v3a2 2 0 0 1-2 2A16 16 0 0 1 4.5 5.5a2 2 0 0 1 2-2z" /></Icon>;
export const MailIcon = () => <Icon><path d="M3.5 6h17v12h-17zM4 6.5l8 6.5 8-6.5" /></Icon>;
export const CopyIcon = () => <Icon><path d="M9 9h10.5v11H9zM15 9V4.5H4.5v11H9" /></Icon>;
