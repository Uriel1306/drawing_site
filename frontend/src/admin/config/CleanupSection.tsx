import { useState } from 'react';
import { Button } from '../../ui/Button';
import { Banner } from '../../ui/feedback';
import { runCleanup } from '../api';
import { adminMessage } from '../errors';
import { useSession } from '../session';

const count = (files: number) => (files === 0 ? 'לא היו קבצים למחיקה.' : files === 1 ? 'נמחק קובץ אחד.' : `נמחקו ${files} קבצים.`);

export function CleanupSection() {
  const { guard } = useSession();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'alert' | 'notice'; text: string } | null>(null);

  async function run() {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const { pathA, pathB } = await guard(runCleanup());
      const text = count(pathA.deletedFiles + pathB.deletedFiles);
      if (pathA.failed || pathB.failed) setMessage({ tone: 'alert', text: `${text} חלק מהניקוי נכשל, והוא ינוסה שוב אוטומטית בתוך שעה.` });
      else setMessage({ tone: 'notice', text });
    } catch (error) {
      setMessage({ tone: 'alert', text: adminMessage(error) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="mt-10 mb-6 border-y border-hairline">
      <summary className="flex min-h-12 items-center text-muted underline underline-offset-4">תחזוקה</summary>
      <div className="max-w-xl pb-5">
        <h2 className="font-bold">ניקוי קבצים ישנים</h2>
        <p className="mt-1 mb-4 text-muted">
          מוחק תמונות שהועלו ולא הוזמנו במשך יומיים, ותמונות של הזמנות שלא שולמו במשך 30 יום. זה קורה לבד בכל שעה, ובדרך כלל אין צורך
          ללחוץ. הזמנות ששולמו והגלריה לא נפגעות.
        </p>
        <Button variant="secondary" aria-disabled={busy} onClick={() => void run()}>
          {busy ? 'מנקים…' : 'ניקוי עכשיו'}
        </Button>
        {message ? (
          <div className="mt-4">
            <Banner tone={message.tone}>{message.text}</Banner>
          </div>
        ) : null}
      </div>
    </details>
  );
}
