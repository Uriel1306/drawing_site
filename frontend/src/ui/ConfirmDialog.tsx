import { useId, type ReactNode, type RefObject } from 'react';
import { Button } from './Button';
import { Dialog } from './Dialog';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  body: ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
  fallbackFocus?: RefObject<HTMLElement | null>;
}

/** The site's only confirmation prompt; `window.confirm` is never used. Cancel comes first, so it gets the initial focus. */
export function ConfirmDialog({ open, title, body, confirmLabel, onConfirm, onClose, fallbackFocus }: ConfirmDialogProps) {
  const id = useId();
  return (
    <Dialog
      open={open}
      onClose={onClose}
      role="alertdialog"
      labelledBy={`${id}-title`}
      describedBy={`${id}-body`}
      fallbackFocus={fallbackFocus}
      className="m-auto max-h-[85dvh] w-[min(26rem,calc(100vw-2rem))] overflow-y-auto rounded-sm"
    >
      <div className="p-6">
        <h2 id={`${id}-title`} className="text-xl font-bold">
          {title}
        </h2>
        <div id={`${id}-body`} className="mt-2 text-muted">
          {body}
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <Button variant="secondary" onClick={onClose}>
            ביטול
          </Button>
          <Button onClick={onConfirm}>{confirmLabel}</Button>
        </div>
      </div>
    </Dialog>
  );
}
