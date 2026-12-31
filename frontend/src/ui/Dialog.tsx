import { useEffect, useRef, type ReactNode, type RefObject, type SyntheticEvent } from 'react';
import { LiveRegion } from './LiveRegion';

interface DialogProps {
  open: boolean;
  /** Called for Escape and the backdrop. The parent closes the dialog by setting `open` to false. */
  onClose: () => void;
  labelledBy: string;
  describedBy?: string;
  role?: 'dialog' | 'alertdialog';
  /** Focused after closing when the element that opened the dialog is gone. */
  fallbackFocus?: RefObject<HTMLElement | null>;
  className?: string;
  children: ReactNode;
}

/** Modal base on the native `<dialog>`, which traps focus and returns it to the trigger. */
export function Dialog({ open, onClose, labelledBy, describedBy, role, fallbackFocus, className = '', children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!open || !dialog) return;
    dialog.showModal();
    return () => {
      dialog.close();
      const active = document.activeElement;
      if (!active || active === document.body) fallbackFocus?.current?.focus();
    };
  }, [open, fallbackFocus]);

  // `open` alone decides what is shown, so the native state can never drift from the browser history.
  function handleCancel(event: SyntheticEvent<HTMLDialogElement>) {
    if (event.target !== event.currentTarget) return;
    event.preventDefault();
    // Chrome can send one Escape to several dialogs at once; only the innermost one reacts.
    if (event.currentTarget.querySelector('dialog[open]')) return;
    onClose();
  }

  // Chrome may close a dialog despite preventDefault() when Escape or Back is pressed twice.
  function handleClose(event: SyntheticEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget && open && !event.currentTarget.open) onClose();
  }

  return (
    <dialog
      ref={ref}
      role={role}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      onCancel={handleCancel}
      onClose={handleClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className={`overscroll-contain border-control bg-paper text-ink backdrop:bg-black/50 dark:border dark:backdrop:bg-black/70 ${className}`}
    >
      {open ? children : null}
      <LiveRegion />
    </dialog>
  );
}
