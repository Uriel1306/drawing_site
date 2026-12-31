import type { GalleryItem } from '@shira/shared';
import { Ltr } from '../ui/BidiText';
import { ButtonLink } from '../ui/Button';
import { SmartImage } from '../ui/SmartImage';
import { LightboxFrame } from './LightboxFrame';
import { DRAWING_LABEL, ORIGINAL_LABEL } from './PairCard';

const SIZES = '(min-width: 640px) 45vw, 92vw';

interface LightboxProps {
  pair: GalleryItem | undefined;
  /** Position in the gallery, from 1. */
  number: number;
  onClose: () => void;
}

/** One pair without cropping. */
export const Lightbox = ({ pair, number, onClose }: LightboxProps) => (
  <LightboxFrame
    open={pair !== undefined}
    onClose={onClose}
    title={
      <>
        דוגמה <Ltr>{number}</Ltr>
      </>
    }
  >
    {pair ? (
      <>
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
      </>
    ) : null}
  </LightboxFrame>
);
