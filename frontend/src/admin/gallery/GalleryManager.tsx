import { MAX_GALLERY_PAIRS, type GalleryItem } from '@shira/shared';
import { useEffect, useRef, useState } from 'react';
import { ApiRequestError } from '../../api';
import { PairCard, PairCardSkeleton } from '../../gallery/PairCard';
import { useGallery } from '../../gallery/useGallery';
import { Page } from '../../layout/Page';
import { announce } from '../../ui/announcer';
import { Ltr } from '../../ui/BidiText';
import { Button } from '../../ui/Button';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { Banner } from '../../ui/feedback';
import { deletePair, movePair } from '../api';
import { adminMessage } from '../errors';
import { useSession } from '../session';
import { UploadPairForm } from './UploadPairForm';

type Direction = 'up' | 'down';
const LIST_ID = 'gallery-list';
const buttonId = (direction: Direction, id: string) => `move-${direction}-${id}`;
const small = 'min-h-11 px-4 aria-disabled:border-hairline aria-disabled:text-muted';

export function GalleryManager() {
  const { items, failed, reload } = useGallery();
  const { guard } = useSession();
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState<GalleryItem | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  /** Focused once the new list is shown: the browser drops the focus when its element moves or disappears. */
  const refocus = useRef<string | null>(null);

  useEffect(() => {
    if (!refocus.current) return;
    document.getElementById(refocus.current)?.focus();
    refocus.current = null;
  }, [items]);

  async function change(action: () => Promise<unknown>, done: string) {
    if (busy) return;
    setBusy(true);
    setFailure(null);
    try {
      await guard(action());
      announce(done);
      reload();
    } catch (error) {
      refocus.current = null;
      setFailure(adminMessage(error, 'הסדר השתנה בינתיים בחלון אחר. הסדר העדכני מוצג כאן.'));
      if (error instanceof ApiRequestError && (error.code === 'CONFLICT' || error.code === 'NOT_FOUND')) reload();
    } finally {
      setBusy(false);
    }
  }

  function move(index: number, direction: Direction) {
    const item = items?.[index];
    const target = direction === 'up' ? index - 1 : index + 1;
    const neighbor = items?.[target];
    if (!item || !neighbor || busy) return;
    refocus.current = buttonId(direction, item.id);
    void change(() => movePair(item.id, { direction, neighborId: neighbor.id }), `הועבר למקום ${target + 1}`);
  }

  return (
    <Page title="ניהול הגלריה" heading="גלריה" headingClassName="mx-auto max-w-3xl pt-6 pb-4 text-2xl">
      <section className="mx-auto max-w-3xl rounded-sm border border-hairline bg-surface p-4 sm:p-6">
        <h2 className="mb-4 text-xl font-bold">זוג חדש</h2>
        <UploadPairForm onAdded={reload} />
      </section>

      <section className="mx-auto mt-10 max-w-3xl">
        <h2 id={LIST_ID} tabIndex={-1} className="text-xl font-bold">
          הזוגות באתר{' '}
          {items ? (
            <span className="text-lg font-normal text-muted">
              (<Ltr>{`${items.length}/${MAX_GALLERY_PAIRS}`}</Ltr>)
            </span>
          ) : null}
        </h2>
        <p className="mt-1 mb-5 text-muted">הסדר כאן הוא הסדר באתר. הזוג הראשון מופיע גם בראש דף הבית.</p>
        {failure ? (
          <div className="mb-5">
            <Banner>{failure}</Banner>
          </div>
        ) : null}
        {failed ? (
          <Banner>
            <p>הגלריה לא נטענה.</p>
            <Button variant="secondary" className="mt-3" onClick={reload}>
              ניסיון נוסף
            </Button>
          </Banner>
        ) : !items ? (
          <div aria-busy="true" className="grid max-w-xs gap-6">
            <PairCardSkeleton />
            <PairCardSkeleton />
          </div>
        ) : items.length === 0 ? (
          <p>הגלריה ריקה. הוסיפו את הזוג הראשון בטופס שלמעלה.</p>
        ) : (
          <ol>
            {items.map((item, index) => (
              <li key={item.id} className="grid gap-x-8 gap-y-3 border-t border-hairline py-5 sm:grid-cols-[15rem_minmax(0,1fr)]">
                <PairCard pair={item} sizes="140px" />
                <div className="min-w-0">
                  <p className="font-semibold">
                    מקום <Ltr>{index + 1}</Ltr>
                    {index === 0 ? ', בראש דף הבית' : ''}
                  </p>
                  <p className="mt-1 break-words">{item.originalAlt}</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button
                      id={buttonId('up', item.id)}
                      variant="secondary"
                      className={small}
                      aria-disabled={busy || index === 0}
                      aria-label={`למעלה, זוג ${index + 1}`}
                      onClick={() => move(index, 'up')}
                    >
                      למעלה
                    </Button>
                    <Button
                      id={buttonId('down', item.id)}
                      variant="secondary"
                      className={small}
                      aria-disabled={busy || index === items.length - 1}
                      aria-label={`למטה, זוג ${index + 1}`}
                      onClick={() => move(index, 'down')}
                    >
                      למטה
                    </Button>
                    <button
                      type="button"
                      aria-label={`מחיקה, זוג ${index + 1}`}
                      onClick={() => setAsking(item)}
                      className="min-h-11 px-4 text-danger underline underline-offset-4"
                    >
                      מחיקה
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>
      <ConfirmDialog
        open={asking !== null}
        title="למחוק את הזוג מהגלריה?"
        body={
          <>
            <p>{asking?.originalAlt}</p>
            <p className="mt-2">שתי התמונות יימחקו מהאתר מיד, ואי אפשר לשחזר אותן.</p>
          </>
        }
        confirmLabel="מחיקה"
        onConfirm={() => {
          const item = asking;
          setAsking(null);
          if (!item || busy) return;
          refocus.current = LIST_ID;
          void change(() => deletePair(item.id), 'הזוג נמחק');
        }}
        onClose={() => setAsking(null)}
      />
    </Page>
  );
}
