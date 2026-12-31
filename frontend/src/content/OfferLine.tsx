import { useSiteConfig } from '../config/SiteConfigProvider';
import { BidiText, Price } from '../ui/BidiText';

/** The offer in one line, entirely from the config. Keeps its height while loading. */
export function OfferLine() {
  const { config } = useSiteConfig();
  return (
    <p className="min-h-6 text-muted">
      {config ? (
        <>
          החל מ־
          <Price ils={Math.min(...config.pricing.sizes.map((size) => size.priceIls))} />, כולל מסגרת. מוכן תוך{' '}
          <BidiText>{config.contact.turnaroundText}</BidiText>.
        </>
      ) : null}
    </p>
  );
}
