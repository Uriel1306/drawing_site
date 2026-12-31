import type { ReactNode } from 'react';
import { IconButton } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { CloseIcon } from '../ui/icons';

interface LightboxFrameProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
}

/** A nearly full-screen dialog for pictures: a title, a close button that stays in view, and the content. */
export const LightboxFrame = ({ open, onClose, title, children }: LightboxFrameProps) => (
  <Dialog
    open={open}
    onClose={onClose}
    labelledBy="lightbox-title"
    className="m-auto h-dvh max-h-none w-full max-w-none sm:h-auto sm:max-h-[94dvh] sm:w-[min(70rem,94vw)] sm:rounded-sm"
  >
    <div className="page-gutter flex h-full flex-col pt-[env(safe-area-inset-top)] pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div className="sticky top-0 flex min-h-14 items-center justify-between bg-paper">
        <h2 id="lightbox-title" className="text-lg font-bold">
          {title}
        </h2>
        <IconButton label="סגירה" onClick={onClose}>
          <CloseIcon />
        </IconButton>
      </div>
      {children}
    </div>
  </Dialog>
);
