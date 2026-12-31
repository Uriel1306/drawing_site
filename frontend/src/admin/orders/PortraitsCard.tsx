import type { AdminOrder, AdminOrderItem } from '@shira/shared';
import { useState, type CSSProperties } from 'react';
import { LightboxFrame } from '../../gallery/LightboxFrame';
import { useOverlay } from '../../overlay/useOverlay';
import { BidiText, Ltr } from '../../ui/BidiText';
import { buttonStyles } from '../../ui/Button';
import { Card } from '../Card';
import { Money } from '../Money';
import { stackWidth } from './deck';
import { Photo, PortraitDeck } from './PortraitDeck';

/** Everything needed to draw this portrait. The note is always shown whole. */
const PortraitDetails = ({ item }: { item: AdminOrderItem }) => (
  <div className="flex min-w-0 flex-col items-start gap-4">
    <div>
      <p className="text-xl font-bold">
        <BidiText>{item.sizeLabel}</BidiText>
      </p>
      <p className="mt-1">
        <BidiText>{item.sizeDimensions}</BidiText>, מסגרת <BidiText>{item.frameLabel}</BidiText>
      </p>
      <p>
        {item.selectedFiguresCount === 1 ? (
          'דמות אחת'
        ) : (
          <>
            <Ltr>{item.selectedFiguresCount}</Ltr> דמויות
          </>
        )}
      </p>
      <p className="mt-1 text-muted">
        <Money ils={item.totalIls} />
      </p>
    </div>
    {item.notes ? (
      <div className="w-full">
        <p className="font-semibold">הערות הלקוח</p>
        <p className="mt-1 break-words whitespace-pre-line">{item.notes}</p>
      </div>
    ) : null}
    {item.downloadUrl ? (
      <a href={item.downloadUrl} download className={buttonStyles.secondary}>
        הורדת המקור
      </a>
    ) : (
      <p className="text-danger">קובץ המקור אינו זמין. אפשר לבקש מהלקוח תמונה חדשה.</p>
    )}
  </div>
);

export function PortraitsCard({ order, onStale }: { order: AdminOrder; onStale: () => void }) {
  const lightbox = useOverlay('photo');
  // By id, so that reloading the order for fresh links stays on the same portrait.
  const [activeId, setActiveId] = useState<string | null>(null);
  const { items } = order;
  const active = Math.max(0, items.findIndex((item) => item.id === activeId));
  const item = items[active];
  const open = items.find(({ id }) => id === lightbox.id);
  if (!item) return null;

  return (
    <Card aria-labelledby="portraits-title">
      <h3 id="portraits-title" className="sr-only">
        תמונות לציור
      </h3>
      <div className="@container">
        <div
          style={{ '--peeks': `${stackWidth(0, items.length)}px` } as CSSProperties}
          className="portrait-layout grid grid-cols-1 gap-6 @min-[50rem]:grid-cols-[auto_minmax(0,36rem)] @min-[50rem]:gap-8"
        >
          <PortraitDeck
            items={items}
            active={active}
            onActive={(index) => setActiveId(items[index]!.id)}
            onOpen={() => lightbox.open(item.id)}
            onStale={onStale}
          />
          <PortraitDetails item={item} />
        </div>
      </div>
      <LightboxFrame open={open !== undefined} onClose={lightbox.close} title={`תמונה ${items.findIndex(({ id }) => id === open?.id) + 1}`}>
        {open ? (
          <div className="grid min-h-0 grow content-start gap-6 overflow-y-auto pb-2 sm:grid-cols-[minmax(0,1fr)_18rem]">
            <Photo url={open.displayUrl} alt="התמונה בגודל מלא" onError={onStale} className="max-h-[68dvh] min-h-48 w-full sm:max-h-[78dvh]" />
            <PortraitDetails item={open} />
          </div>
        ) : null}
      </LightboxFrame>
    </Card>
  );
}
