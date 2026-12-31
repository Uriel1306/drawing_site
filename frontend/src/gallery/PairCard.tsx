import type { GalleryItem } from '@shira/shared';
import { Skeleton } from '../ui/feedback';
import { SmartImage } from '../ui/SmartImage';

export const ORIGINAL_LABEL = 'צילום מקורי';
export const DRAWING_LABEL = 'דיוקן בעיפרון';

/** One photo and its drawing in a shared frame, cropped equally, so the two read as a pair. */
export const PairCard = ({ pair, sizes, eager }: { pair: GalleryItem; sizes: string; eager?: boolean }) => (
  <div className="grid grid-cols-2 gap-2 rounded-sm border border-hairline bg-surface p-2">
    {(['original', 'drawing'] as const).map((kind) => (
      <figure key={kind}>
        <SmartImage
          {...pair[kind]}
          alt={kind === 'original' ? pair.originalAlt : pair.drawingAlt}
          sizes={sizes}
          eager={eager}
          className="aspect-3/4 w-full object-cover object-center"
        />
        <figcaption className="pt-2 text-center text-sm text-muted">
          {kind === 'original' ? ORIGINAL_LABEL : DRAWING_LABEL}
        </figcaption>
      </figure>
    ))}
  </div>
);

export const PairCardSkeleton = () => (
  <div aria-hidden="true" className="grid grid-cols-2 gap-2 rounded-sm border border-hairline bg-surface p-2">
    {[ORIGINAL_LABEL, DRAWING_LABEL].map((label) => (
      <div key={label}>
        <Skeleton className="aspect-3/4 w-full" />
        <p className="pt-2 text-center text-sm text-muted">{label}</p>
      </div>
    ))}
  </div>
);
