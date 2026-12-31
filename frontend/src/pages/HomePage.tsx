import type { GalleryItem } from '@shira/shared';
import { useRef } from 'react';
import { Link } from 'react-router';
import { useSiteConfig } from '../config/SiteConfigProvider';
import { FAQ } from '../content/faq';
import { FaqList } from '../content/FaqList';
import { OfferLine } from '../content/OfferLine';
import { Carousel, CarouselSkeleton } from '../gallery/Carousel';
import { useGallery } from '../gallery/useGallery';
import { Page } from '../layout/Page';
import { StickyOrderBar } from '../layout/StickyOrderBar';
import { BidiText } from '../ui/BidiText';
import { ButtonLink } from '../ui/Button';
import { SmartImage } from '../ui/SmartImage';

const h2 = 'text-3xl font-bold tracking-tight lg:text-4xl';
const textLink = 'inline-flex min-h-11 items-center font-semibold underline underline-offset-8';
const HERO_ORIGINAL = 'col-span-8 col-start-1 row-span-1 row-start-1 aspect-3/4 w-full';
const HERO_DRAWING = 'col-span-7 col-start-6 row-span-2 row-start-1 aspect-3/4 w-full self-end border-4 border-paper';
const HOME_FAQ = FAQ.filter((entry) => entry.onHome);

/**
 * The photo is the only colour; the drawing lies over its corner, as if just taken off the desk.
 * The whole pair is 1.19 times as tall as it is wide, so limiting the width by the screen height keeps it
 * above the fold without touching any aspect ratio. The rem values are everything else on that screen.
 * Without a pair, while loading or after a failure, the shading holds its place.
 */
const HeroPair = ({ pair }: { pair: GalleryItem | undefined }) => (
  <div className="mx-auto mt-5 grid w-[min(100%,max(13rem,calc((100svh-26rem)/1.19)))] grid-cols-12 grid-rows-[3fr_1fr] lg:me-0 lg:mt-10 lg:w-[min(100%,max(18rem,calc((100svh-8.5rem)/1.19)))]">
    {pair ? (
      <>
        <SmartImage
          {...pair.original}
          alt={pair.originalAlt}
          sizes="(min-width: 1024px) 380px, 62vw"
          eager
          className={`${HERO_ORIGINAL} object-cover object-center`}
        />
        <SmartImage
          {...pair.drawing}
          alt={pair.drawingAlt}
          sizes="(min-width: 1024px) 330px, 54vw"
          eager
          className={`${HERO_DRAWING} object-cover object-center`}
        />
      </>
    ) : (
      <>
        <div aria-hidden="true" className={`hatch ${HERO_ORIGINAL}`} />
        <div aria-hidden="true" className={`hatch ${HERO_DRAWING}`} />
      </>
    )}
  </div>
);

export function HomePage() {
  const { config } = useSiteConfig();
  const { items, failed } = useGallery();
  const heroCta = useRef<HTMLDivElement>(null);
  const carouselCta = useRef<HTMLDivElement>(null);
  const cardCta = useRef<HTMLDivElement>(null);
  const steps = [
    { title: 'בוחרים תמונה', text: 'תמונה ברורה של הפנים, באור טוב. גם תמונה ישנה או סרוקה מתאימה.' },
    {
      title: 'בוחרים גודל, מסגרת ומספר דמויות',
      text: 'מסמנים כמה דמויות מופיעות בתמונה, והמחיר מתעדכן מיד. המסגרת כלולה בו.',
    },
    {
      title: 'אני מציירת',
      text: `בעיפרון, ביד, שכבה אחרי שכבה.${config ? ` זמן ההכנה הוא ${config.contact.turnaroundText}.` : ''}`,
    },
    {
      title: 'באים לאסוף',
      text: `הדיוקן מחכה לכם ארוז היטב, בתיאום מראש.${config ? ` מקום האיסוף: ${config.pickupLocation}.` : ''}`,
    },
  ];

  return (
    <Page
      title="דיוקן עיפרון בעבודת יד מתמונה"
      heading="מהתמונה שלכם, לציור בעיפרון"
      headingClassName="pt-6 text-[2.75rem] leading-[1.05] sm:text-6xl lg:max-w-[11ch] lg:pt-14 lg:text-7xl"
      intro={
        <>
          <p className="mt-3 max-w-md text-lg text-muted lg:mt-6">
            שולחים לי תמונה של מי שאתם אוהבים, ואני מציירת אותה ביד וממסגרת. נשאר רק לתלות.
          </p>
          <div ref={heroCta} className="mt-5 lg:mt-8">
            <ButtonLink to="/order" className="min-h-14 w-full text-xl sm:w-auto sm:px-14 lg:min-h-16">
              להזמנת דיוקן
            </ButtonLink>
          </div>
          <div className="mt-2 lg:mt-4">
            <OfferLine />
          </div>
        </>
      }
      // The first pair in the gallery's order is the one shown here.
      aside={items?.length === 0 ? null : <HeroPair pair={items?.[0]} />}
    >
      <section className="mt-16 lg:mt-24">
        <h2 className={`mb-6 ${h2}`}>הצילום, והדיוקן שיצא ממנו</h2>
        {items && items.length > 0 ? (
          <Carousel pairs={items} />
        ) : items || failed ? (
          <p className="text-lg">{failed ? 'העבודות לא נטענו כרגע.' : 'העבודות יעלו לכאן בקרוב.'}</p>
        ) : (
          <CarouselSkeleton />
        )}
        <div ref={carouselCta} className="mt-5 flex flex-wrap items-center gap-x-8 gap-y-3">
          <ButtonLink to="/order" className="max-sm:w-full">
            אהבתם? להזמנת דיוקן
          </ButtonLink>
          <Link to="/gallery" className={textLink}>
            לכל העבודות בגלריה
          </Link>
        </div>
      </section>

      <section className="mt-20 lg:mt-28">
        <h2 className={h2}>איך זה עובד</h2>
        <ol className="mt-8 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map(({ title, text }, index) => (
            <li key={title} className="border-t-2 border-ink pt-4">
              <h3 className="text-xl font-bold">
                <span className="me-2 font-normal text-muted">{index + 1}</span>
                {title}
              </h3>
              <p className="mt-2 text-muted">
                <BidiText>{text}</BidiText>
              </p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-20 grid gap-x-16 gap-y-10 lg:mt-28 lg:grid-cols-[1fr_22rem]">
        <div>
          <h2 className={`mb-6 ${h2}`}>שאלות שחוזרות</h2>
          <FaqList entries={HOME_FAQ} />
          <Link to="/faq" className={`mt-2 ${textLink}`}>
            לכל השאלות והתשובות
          </Link>
        </div>
        <aside aria-label="הזמנה" className="self-start rounded-sm border-2 border-ink bg-surface p-6 lg:mt-16">
          <h2 className="text-2xl font-bold">יש לכם תמונה? אפשר להתחיל</h2>
          <p className="mt-2 mb-3">בוחרים תמונה, גודל ומסגרת, ורואים את המחיר לפני שמזמינים.</p>
          <OfferLine />
          <div ref={cardCta} className="mt-5">
            <ButtonLink to="/order" className="w-full">
              להזמנת דיוקן
            </ButtonLink>
          </div>
        </aside>
      </section>

      <StickyOrderBar after={heroCta} others={[carouselCta, cardCta]} />
    </Page>
  );
}
