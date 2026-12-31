import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { ConfigError } from '../config/ConfigError';
import { useSiteConfig } from '../config/SiteConfigProvider';
import { entryState, useBackOnce, useOverlay } from '../overlay/useOverlay';
import { announce } from '../ui/announcer';
import { Price } from '../ui/BidiText';
import { ButtonLink, IconButton } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Dialog } from '../ui/Dialog';
import { Banner, Skeleton } from '../ui/feedback';
import { CloseIcon } from '../ui/icons';
import { CartItemRow } from './CartItemRow';
import { CheckoutCta } from './CheckoutCta';
import { summarizeCart } from './resolve';
import type { CartNotice } from './store';
import { cartStore, useCart } from './useCart';

const NOTICES: Record<Exclude<CartNotice, null>, string> = {
  memory: 'הדפדפן חוסם שמירה, ולכן העגלה תישמר רק עד סגירת הדף.',
  reset: 'לא הצלחנו לקרוא את העגלה הקודמת, ולכן היא רוקנה. אפשר להוסיף את הדיוקנאות מחדש.',
  newer: 'האתר עודכן. רעננו את הדף כדי לראות את העגלה המלאה.',
};

/** The address `/cart`, drawn over the page it was opened from. */
export function CartDrawer() {
  const location = useLocation();
  const navigate = useNavigate();
  const goBack = useBackOnce();
  const heading = useRef<HTMLHeadingElement>(null);
  const { items, notice } = useCart();
  const { config, failed, refresh } = useSiteConfig();
  const removal = useOverlay('remove-item');

  const open = location.pathname === '/cart';
  useEffect(() => {
    if (open) refresh();
  }, [open, refresh]);

  // Another tab may remove the item while its dialog is open, and Forward may bring back a finished one.
  const removalExists = items.some((item) => item.objectKeys.raw === removal.id);
  const staleRemoval = removal.id !== null && !removalExists;
  const closeRemoval = useRef(removal.close);
  useEffect(() => {
    closeRemoval.current = removal.close;
  });
  useEffect(() => {
    if (staleRemoval) closeRemoval.current();
  }, [staleRemoval]);

  function close() {
    // Opened directly by its address: there is no page of ours to go back to.
    if (entryState(location).background) goBack();
    else void navigate('/', { replace: true });
  }

  function remove() {
    if (removal.id === null) return;
    cartStore.remove(removal.id);
    announce('הדיוקן הוסר מהעגלה');
    // The effect above closes the dialog, now that its item is gone.
  }

  const summary = config ? summarizeCart(items, config.pricing, Math.floor(Date.now() / 1000)) : null;

  return (
    <Dialog
      open={open}
      onClose={close}
      labelledBy="cart-title"
      className="my-0 ms-auto me-0 h-dvh max-h-none w-full max-w-none sm:max-w-105"
    >
      <div className="flex h-full flex-col">
        <header className="page-gutter flex items-center justify-between border-b border-hairline pt-[max(0.5rem,env(safe-area-inset-top))] pb-2">
          <h2 id="cart-title" ref={heading} tabIndex={-1} className="text-xl font-bold">
            העגלה שלי
          </h2>
          <IconButton label="סגירת העגלה" onClick={close}>
            <CloseIcon />
          </IconButton>
        </header>

        <div className="page-gutter grow overflow-y-auto overscroll-contain py-4">
          {notice ? <Banner tone="notice">{NOTICES[notice]}</Banner> : null}
          {items.length === 0 ? (
            <div className="py-10">
              <p className="text-lg">העגלה ריקה. בחרו תמונה ונתחיל.</p>
              <ButtonLink to="/order" replace className="mt-5">
                להזמנת דיוקן
              </ButtonLink>
            </div>
          ) : failed ? (
            <ConfigError />
          ) : !summary ? (
            <Skeleton className="h-28" />
          ) : (
            <ul>
              {summary.lines.map(({ item, resolved }) => (
                <CartItemRow
                  key={item.objectKeys.raw}
                  item={item}
                  resolved={resolved}
                  onRemove={() => removal.open(item.objectKeys.raw)}
                />
              ))}
            </ul>
          )}
        </div>

        {summary && items.length > 0 ? (
          <footer className="page-gutter border-t border-hairline bg-surface pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <p className="mb-3 flex justify-between text-xl font-bold">
              <span>סה״כ</span>
              <Price ils={summary.total} />
            </p>
            <CheckoutCta hasProblems={summary.hasProblems} />
          </footer>
        ) : null}
      </div>

      <ConfirmDialog
        open={removalExists}
        title="להסיר את הדיוקן מהעגלה?"
        body="התמונה והבחירות שלכם יימחקו מהעגלה, וכדי להזמין יהיה צריך להעלות את התמונה מחדש."
        confirmLabel="הסרה"
        onConfirm={remove}
        onClose={removal.close}
        fallbackFocus={heading}
      />
    </Dialog>
  );
}
