import type { AdminOrderItem } from '@shira/shared';
import { useState, type KeyboardEvent } from 'react';
import { Ltr } from '../../ui/BidiText';
import { IconButton } from '../../ui/Button';
import { NextIcon, PreviousIcon } from '../../ui/icons';
import { hiddenCount, PEEK, peekStyle, step, visibleCards } from './deck';

interface PhotoProps {
  url: string | null;
  alt: string;
  className?: string;
  /** The link may simply have expired. */
  onError: () => void;
}

/** Fresh links have a new address, so a photo that failed is tried again after the order is reloaded. */
export function Photo({ url, alt, className = '', onError }: PhotoProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  if (!url || url === failedUrl) {
    return (
      <div role="img" aria-label={`${alt}: הקובץ אינו זמין`} className={`flex items-center justify-center p-4 text-center text-muted ${className}`}>
        הקובץ אינו זמין
      </div>
    );
  }
  return (
    <img
      src={url}
      alt={alt}
      decoding="async"
      draggable={false}
      onError={() => {
        setFailedUrl(url);
        onError();
      }}
      className={`object-contain ${className}`}
    />
  );
}

interface PortraitDeckProps {
  items: AdminOrderItem[];
  active: number;
  onActive: (index: number) => void;
  onOpen: () => void;
  onStale: () => void;
}

/**
 * One portrait in full, with the next few sticking out behind it like pages of a book. The pictures move; the
 * buttons over them stay where they are, so the focus is never lost with a card that leaves the stack.
 */
export function PortraitDeck({ items, active, onActive, onOpen, onStale }: PortraitDeckProps) {
  const count = items.length;
  const cards = visibleCards(active, count);
  const hidden = hiddenCount(count);
  const move = (by: 1 | -1) => onActive(step(active, by, count));

  function handleKey(event: KeyboardEvent) {
    // Reading runs from right to left, and so does the stack: left is next.
    const by = event.key === 'ArrowLeft' ? 1 : event.key === 'ArrowRight' ? -1 : null;
    if (by === null || count === 1) return;
    event.preventDefault();
    move(by);
  }

  return (
    <div role="group" aria-label="תמונות לציור" onKeyDown={handleKey} className="w-(--stack) max-w-full">
      <div className="relative h-(--size)">
        {cards.map((index, depth) => {
          const { shift, scale, opacity, zIndex } = peekStyle(depth);
          return (
            <div
              key={items[index]!.id}
              aria-hidden={depth > 0}
              style={{ transform: `translateX(${-shift}px) scale(${scale})`, transformOrigin: '0% 50%', opacity, zIndex }}
              className={`absolute start-0 top-0 size-(--size) overflow-hidden rounded-md border border-hairline bg-workspace transition-[transform,opacity] duration-200 ${depth > 0 ? 'hidden @md:block' : ''}`}
            >
              <Photo url={items[index]!.thumbUrl} alt={depth === 0 ? `תמונה ${index + 1} מתוך ${count}` : ''} onError={onStale} className="size-full" />
            </div>
          );
        })}
        {items[active]!.displayUrl ? (
          <button
            type="button"
            aria-haspopup="dialog"
            aria-label={`הגדלת תמונה ${active + 1}`}
            onClick={onOpen}
            className="absolute start-0 top-0 z-4 size-(--size) cursor-zoom-in rounded-md"
          />
        ) : null}
        {/* The stepper does the same from the keyboard. */}
        {cards.slice(1).map((index, position) => (
          <button
            key={position}
            type="button"
            tabIndex={-1}
            aria-label={`מעבר לתמונה ${index + 1}`}
            onClick={() => onActive(index)}
            style={{ insetInlineStart: `calc(var(--size) + ${PEEK * position}px)`, width: PEEK }}
            className="absolute top-0 z-4 hidden h-full items-center justify-center @md:flex"
          >
            {hidden > 0 && position === cards.length - 2 ? (
              <span className="rounded-full bg-ink px-1.5 py-0.5 text-sm font-bold text-paper">
                <Ltr>+{hidden}</Ltr>
              </span>
            ) : null}
          </button>
        ))}
      </div>
      {count > 1 ? (
        <div className="mt-3 flex w-(--size) items-center justify-center gap-3">
          <IconButton label="לתמונה הקודמת" onClick={() => move(-1)}>
            <PreviousIcon />
          </IconButton>
          <p aria-live="polite" className="min-w-14 text-center">
            <span aria-hidden="true">
              <Ltr>
                {active + 1} / {count}
              </Ltr>
            </span>
            <span className="sr-only">{`תמונה ${active + 1} מתוך ${count}`}</span>
          </p>
          <IconButton label="לתמונה הבאה" onClick={() => move(1)}>
            <NextIcon />
          </IconButton>
        </div>
      ) : null}
    </div>
  );
}
