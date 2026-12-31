import type { GalleryPair } from '../content/gallery';
import { Ltr } from '../ui/BidiText';
import { ButtonLink, IconButton } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { CloseIcon } from '../ui/icons';
import { SmartImage } from '../ui/SmartImage';
import { DRAWING_LABEL, ORIGINAL_LABEL } from './PairCard';

const SIZES = '(min-width: 640px) 45vw, 92vw';

interface LightboxProps {
  pair: GalleryPair | undefined;
  /** Position in the gallery, from 1. */
  number: number;
  onClose: () => void;
}

/** One pair without cropping. */
export const Lightbox = ({ pair, number, onClose }: LightboxProps) => (
  <Dialog
    open={pair !== undefined}
    onClose={onClose}
    labelledBy="lightbox-title"
    className="m-auto h-dvh max-h-none w-full max-w-none sm:h-auto sm:max-h-[94dvh] sm:w-[min(70rem,94vw)] sm:rounded-sm"
  >
    {pair ? (
      <div className="page-gutter flex h-full flex-col pt-[env(safe-area-inset-top)] pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="sticky top-0 flex min-h-14 items-center justify-between bg-paper">
          <h2 id="lightbox-title" className="text-lg font-bold">
            דוגמה <Ltr>{number}</Ltr>
          </h2>
          <IconButton label="סגירה" onClick={onClose}>
            <CloseIcon />
          </IconButton>
        </div>
        <div className="grid min-h-0 grow gap-4 max-sm:grid-rows-2 sm:grid-cols-2">
          {(['original', 'drawing'] as const).map((kind) => (
            <figure key={kind} className="flex min-h-0 flex-col items-center">
              <SmartImage
                {...pair[kind]}
                alt={kind === 'original' ? pair.originalAlt : pair.drawingAlt}
                sizes={SIZES}
                eager
                className="min-h-0 w-auto max-w-full grow object-contain sm:max-h-[70dvh]"
              />
              <figcaption className="mt-1.5 text-sm text-muted">
                {kind === 'original' ? ORIGINAL_LABEL : DRAWING_LABEL}
              </figcaption>
            </figure>
          ))}
        </div>
        <ButtonLink to="/order" replace className="mt-4 sm:self-start">
          להזמנת דיוקן דומה
        </ButtonLink>
      </div>
    ) : null}
  </Dialog>
);
