import { useState } from 'react';
import { BidiText, Ltr, Price } from '../ui/BidiText';
import { Button } from '../ui/Button';
import type { ResolvedItem } from './resolve';
import type { CartItem } from './schema';

const PROBLEMS = {
  expired: 'פג תוקף התמונה. הסירו את הדיוקן והעלו את התמונה מחדש.',
  unavailable: 'האפשרות שבחרתם כבר לא זמינה. הסירו את הדיוקן והוסיפו אותו מחדש.',
};

/** The signed link stops working with the upload itself, and then the tile takes over. */
function Thumbnail({ path, expired }: { path: string | null; expired: boolean }) {
  const [failed, setFailed] = useState(false);
  const box = 'h-28 w-21 shrink-0 rounded-sm';
  if (!path || failed || expired) {
    return (
      <div className={`hatch flex items-end p-1 ${box}`}>
        <span className="w-full bg-surface text-center text-xs">{expired ? 'פג תוקף' : 'התמונה שמורה'}</span>
      </div>
    );
  }
  return (
    <img
      src={path}
      width={84}
      height={112}
      alt="התמונה שהעליתם"
      onError={() => setFailed(true)}
      className={`hatch object-cover object-center ${box}`}
    />
  );
}

interface CartItemRowProps {
  item: CartItem;
  resolved: ResolvedItem;
  onRemove: () => void;
}

export function CartItemRow({ item, resolved, onRemove }: CartItemRowProps) {
  const ready = resolved.status === 'ready';
  return (
    <li className="flex gap-4 border-b border-hairline py-5">
      <Thumbnail path={item.previewPath} expired={resolved.status === 'expired'} />
      <div className="min-w-0 grow">
        <div className="flex justify-between gap-2 font-semibold">
          <h3>{ready ? resolved.size.label : 'דיוקן עיפרון'}</h3>
          {ready ? <Price ils={resolved.total} /> : null}
        </div>
        <p className="text-muted">
          {ready ? (
            <>
              <BidiText>{resolved.size.dimensions}</BidiText>,{' '}
            </>
          ) : null}
          מסגרת: {item.frame},{' '}
          דמויות בתמונה: <Ltr>{item.selectedFiguresCount}</Ltr>
        </p>
        {item.notes ? <p className="mt-1 wrap-anywhere whitespace-pre-line text-sm">{item.notes}</p> : null}
        {ready ? null : <p className="mt-1 font-medium text-danger">{PROBLEMS[resolved.status]}</p>}
        <Button variant="secondary" className="mt-3 min-h-11 px-4 text-sm" onClick={onRemove}>
          הסרה
        </Button>
      </div>
    </li>
  );
}
