import { GALLERY } from '../content/gallery';
import { Lightbox } from '../gallery/Lightbox';
import { PairCard } from '../gallery/PairCard';
import { Page } from '../layout/Page';
import { useOverlay } from '../overlay/useOverlay';
import { ButtonLink } from '../ui/Button';

const SIZES = '(min-width: 1024px) 180px, (min-width: 640px) 24vw, 45vw';

export function GalleryPage() {
  const lightbox = useOverlay('lightbox');
  const index = GALLERY.findIndex((pair) => pair.id === lightbox.id);
  return (
    <Page title="גלריה" heading="הצילום והציור, זה לצד זה">
      {GALLERY.length === 0 ? (
        <p className="text-lg">העבודות יעלו לכאן בקרוב. בינתיים אפשר כבר להזמין דיוקן.</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {GALLERY.map((pair, position) => (
            <li key={pair.id} className="relative">
              <PairCard pair={pair} sizes={SIZES} eager={position === 0} />
              {/* Covers the card, so either picture opens the pair. */}
              <button
                type="button"
                aria-haspopup="dialog"
                aria-label={`הגדלת דוגמה ${position + 1}`}
                onClick={() => lightbox.open(pair.id)}
                className="absolute inset-0 rounded-sm hover:ring-2 hover:ring-ink"
              />
            </li>
          ))}
        </ul>
      )}
      <ButtonLink to="/order" className="mt-8 max-sm:w-full">
        להזמנת דיוקן
      </ButtonLink>
      <Lightbox pair={GALLERY[index]} number={index + 1} onClose={lightbox.close} />
    </Page>
  );
}
