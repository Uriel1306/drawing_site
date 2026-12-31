import { Lightbox } from '../gallery/Lightbox';
import { PairCard, PairCardSkeleton } from '../gallery/PairCard';
import { useGallery } from '../gallery/useGallery';
import { Page } from '../layout/Page';
import { useOverlay } from '../overlay/useOverlay';
import { Button, ButtonLink } from '../ui/Button';
import { Banner } from '../ui/feedback';

const SIZES = '(min-width: 1024px) 180px, (min-width: 640px) 24vw, 45vw';
const GRID = 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3';

export function GalleryPage() {
  const { items, failed, reload } = useGallery();
  const lightbox = useOverlay('lightbox');
  const index = items?.findIndex((pair) => pair.id === lightbox.id) ?? -1;
  return (
    <Page title="גלריה" heading="הצילום והציור, זה לצד זה">
      {failed ? (
        <Banner>
          <p>העבודות לא נטענו. בדקו את החיבור לאינטרנט ונסו שוב.</p>
          <Button variant="secondary" className="mt-3" onClick={reload}>
            ניסיון נוסף
          </Button>
        </Banner>
      ) : !items ? (
        <div aria-busy="true" className={GRID}>
          {[0, 1, 2, 3, 4, 5].map((slot) => (
            <PairCardSkeleton key={slot} />
          ))}
        </div>
      ) : items.length === 0 ? (
        <p className="text-lg">העבודות יעלו לכאן בקרוב. בינתיים אפשר כבר להזמין דיוקן.</p>
      ) : (
        <ul className={GRID}>
          {items.map((pair, position) => (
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
      <Lightbox pair={items?.[index]} number={index + 1} onClose={lightbox.close} />
    </Page>
  );
}
