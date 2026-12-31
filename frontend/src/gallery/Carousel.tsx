import type { GalleryItem } from '@shira/shared';
import { useEffect, useRef, useState } from 'react';
import { prefersCalm } from '../a11y/preferences';
import { Ltr } from '../ui/BidiText';
import { IconButton } from '../ui/Button';
import { NextIcon, PreviousIcon } from '../ui/icons';
import { PairCard, PairCardSkeleton } from './PairCard';
import { formatRange, visibleRange } from './visible-range';

const SIZES = '(min-width: 1024px) 260px, 40vw';

/** Swipe or use the arrows. Never moves by itself. */
export function Carousel({ pairs }: { pairs: GalleryItem[] }) {
  const track = useRef<HTMLUListElement>(null);
  const [range, setRange] = useState({ first: 0, last: 0 });

  function measure() {
    const list = track.current;
    if (!list) return;
    const next = visibleRange(
      Array.from(list.children, (slide) => slide.getBoundingClientRect()),
      list.getBoundingClientRect(),
    );
    setRange((previous) => (previous.first === next.first && previous.last === next.last ? previous : next));
  }

  useEffect(() => {
    measure();
    const observer = new ResizeObserver(measure);
    if (track.current) observer.observe(track.current);
    return () => observer.disconnect();
  }, []);

  /** Brings the slide to the start of the track, which is its right edge. */
  function show(index: number) {
    const list = track.current;
    const slide = list?.children[Math.max(0, Math.min(index, pairs.length - 1))];
    if (!list || !slide) return;
    // A measured distance works in RTL too, where scrollLeft is negative.
    const distance = slide.getBoundingClientRect().right - list.getBoundingClientRect().right;
    list.scrollBy({ left: distance, behavior: prefersCalm() ? 'auto' : 'smooth' });
  }

  if (pairs.length === 0) return null;
  const { first, last } = range;
  return (
    <section aria-label="דוגמאות של צילום מקורי ודיוקן">
      <ul
        ref={track}
        tabIndex={0}
        onScroll={measure}
        className="flex snap-x snap-mandatory gap-5 overflow-x-auto overscroll-x-contain [scrollbar-width:none] lg:gap-10"
      >
        {pairs.map((pair, index) => (
          <li key={pair.id} className="w-[88%] shrink-0 snap-start lg:w-[calc((100%-2.5rem)/2)]">
            <PairCard pair={pair} sizes={SIZES} eager={index === 0} />
          </li>
        ))}
      </ul>
      {pairs.length > 1 ? (
        <div className="mt-3 flex items-center gap-2">
          <IconButton label="לדוגמאות הקודמות" disabled={first === 0} onClick={() => show(first - (last - first + 1))}>
            <PreviousIcon />
          </IconButton>
          <Ltr>{formatRange(range, pairs.length)}</Ltr>
          <IconButton label="לדוגמאות הבאות" disabled={last === pairs.length - 1} onClick={() => show(last + 1)}>
            <NextIcon />
          </IconButton>
        </div>
      ) : null}
    </section>
  );
}

/** The same height as the loaded carousel, so nothing below it moves. */
export const CarouselSkeleton = () => (
  <div aria-hidden="true">
    <div className="flex gap-5 overflow-hidden lg:gap-10">
      {[0, 1].map((slot) => (
        <div key={slot} className="w-[88%] shrink-0 lg:w-[calc((100%-2.5rem)/2)]">
          <PairCardSkeleton />
        </div>
      ))}
    </div>
    <div className="mt-3 h-[44px]" />
  </div>
);
