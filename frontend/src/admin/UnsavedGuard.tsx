import { useEffect } from 'react';
import { useBlocker } from 'react-router';
import { ConfirmDialog } from '../ui/ConfirmDialog';

/** Whether the open page holds text that was not saved. For actions that are not a navigation, such as logging out. */
export const unsaved = { current: false };

/** Asks before unsaved text is lost. One per page: the router supports a single blocker. */
export function UnsavedGuard({ when }: { when: boolean }) {
  // Dialogs are history entries of the same page, so only a different path counts as leaving.
  const blocker = useBlocker(({ currentLocation, nextLocation }) => when && currentLocation.pathname !== nextLocation.pathname);

  useEffect(() => {
    unsaved.current = when;
    if (!when) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => {
      unsaved.current = false;
      window.removeEventListener('beforeunload', warn);
    };
  }, [when]);

  return (
    <ConfirmDialog
      open={blocker.state === 'blocked'}
      title="יש שינויים שלא נשמרו"
      body="אם תעזבו עכשיו, מה שכתבתם יימחק."
      confirmLabel="יציאה בלי לשמור"
      onConfirm={() => blocker.proceed?.()}
      onClose={() => blocker.reset?.()}
    />
  );
}
