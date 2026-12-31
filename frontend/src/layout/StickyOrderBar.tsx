import { useEffect, useState, type RefObject } from 'react';
import { ButtonLink } from '../ui/Button';

interface StickyOrderBarProps {
  /** The bar stays away until this has scrolled out above the screen. */
  after: RefObject<HTMLElement | null>;
  /** Other order buttons in the page; the bar gives way while one of them is on screen. */
  others: RefObject<HTMLElement | null>[];
}

/**
 * Phones and tablets only: keeps an order button within reach. Sticky at the end of `<main>` rather than
 * fixed, so it stops there and never covers the footer.
 */
export function StickyOrderBar({ after, others }: StickyOrderBarProps) {
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const hero = after.current;
    if (!hero) return;
    const onScreen = new Set<Element>();
    let passedHero = false;
    const observer = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting, boundingClientRect } of entries) {
        if (isIntersecting) onScreen.add(target);
        else onScreen.delete(target);
        if (target === hero) passedHero = !isIntersecting && boundingClientRect.top < 0;
      }
      setShown(passedHero && onScreen.size === 0);
    });
    for (const element of [hero, ...others.map((ref) => ref.current)]) if (element) observer.observe(element);
    return () => observer.disconnect();
    // The refs never change, but `others` is a new array on every render.
  }, []);

  return (
    <div
      className={`sticky bottom-0 z-5 -mx-4 mt-4 border-t border-hairline bg-paper px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] transition-opacity lg:hidden ${shown ? '' : 'invisible opacity-0'}`}
    >
      <ButtonLink to="/order" className="w-full">
        להזמנת דיוקן
      </ButtonLink>
    </div>
  );
}
