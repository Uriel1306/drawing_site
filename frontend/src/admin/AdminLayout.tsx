import { useState, type ReactNode } from 'react';
import { NavLink } from 'react-router';
import { AccessibilityMenu } from '../a11y/AccessibilityMenu';
import { ThemeToggle } from '../theme/ThemeToggle';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Dialog } from '../ui/Dialog';
import { Banner } from '../ui/feedback';
import { LiveRegion } from '../ui/LiveRegion';
import { adminMessage } from './errors';
import { LoginForm } from './LoginForm';
import { useSession } from './session';
import { unsaved } from './UnsavedGuard';

const LINKS = [
  { to: '/admin/orders', label: 'הזמנות' },
  { to: '/admin/config', label: 'מחירים ופרטים' },
  { to: '/admin/gallery', label: 'גלריה' },
];
const linkClass =
  'inline-flex min-h-11 min-w-11 items-center justify-center underline-offset-8 hover:underline aria-[current=page]:font-bold aria-[current=page]:underline';

function LogoutButton({ onFailure }: { onFailure: (message: string | null) => void }) {
  const { leave } = useSession();
  const [asking, setAsking] = useState(false);
  const go = () => {
    onFailure(null);
    leave().catch((error: unknown) => onFailure(adminMessage(error)));
  };
  return (
    <>
      <button type="button" className={linkClass} onClick={() => (unsaved.current ? setAsking(true) : go())}>
        יציאה
      </button>
      <ConfirmDialog
        open={asking}
        title="יש שינויים שלא נשמרו"
        body="אם תצאו עכשיו, מה שכתבתם יימחק."
        confirmLabel="יציאה בלי לשמור"
        onConfirm={() => {
          setAsking(false);
          go();
        }}
        onClose={() => setAsking(false)}
      />
    </>
  );
}

/** Lies over the page instead of replacing it, so nothing typed there is lost. */
function ExpiredDialog() {
  const { state, dismiss } = useSession();
  return (
    <Dialog
      open={state.kind === 'in' && state.expired}
      onClose={dismiss}
      labelledBy="expired-title"
      describedBy="expired-body"
      className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-sm"
    >
      <div className="p-6">
        <h2 id="expired-title" className="text-xl font-bold">
          פג תוקף החיבור
        </h2>
        <p id="expired-body" className="mt-2 mb-5 text-muted">
          התחברו שוב כדי להמשיך. מה שכתבתם בעמוד נשאר במקומו.
        </p>
        <LoginForm />
      </div>
    </Dialog>
  );
}

export function AdminLayout({ children }: { children: ReactNode }) {
  const [failure, setFailure] = useState<string | null>(null);
  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:start-2 focus:top-2 focus:z-20 focus:bg-ink focus:p-3 focus:text-paper"
      >
        דילוג לתוכן
      </a>
      <header className="sticky top-0 z-10 border-b border-hairline bg-paper pt-[env(safe-area-inset-top)]">
        <div className="page-gutter mx-auto flex max-w-[100rem] flex-wrap items-center gap-x-8 lg:min-h-16">
          <p className="flex min-h-11 items-center font-semibold">ניהול האתר</p>
          <nav aria-label="ניהול" className="flex gap-x-5 max-lg:order-last max-lg:w-full lg:gap-x-8">
            {LINKS.map(({ to, label }) => (
              <NavLink key={to} to={to} className={linkClass}>
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="ms-auto flex items-center">
            <ThemeToggle />
            <AccessibilityMenu />
            <span className="ms-2">
              <LogoutButton onFailure={setFailure} />
            </span>
          </div>
        </div>
      </header>
      {failure ? (
        <div className="page-gutter mx-auto max-w-[100rem] pt-4">
          <Banner>{failure}</Banner>
        </div>
      ) : null}
      {children}
      <ExpiredDialog />
      <LiveRegion />
    </>
  );
}
