import { useId } from 'react';
import { Button } from '../ui/Button';

/** Phase 4 connects checkout here and nowhere else. */
export function CheckoutCta({ hasProblems }: { hasProblems: boolean }) {
  const id = useId();
  return (
    <div>
      <Button className="w-full" aria-disabled="true" aria-describedby={id}>
        המשך לתשלום
      </Button>
      <p id={id} className="mt-2 text-center text-sm text-muted">
        {hasProblems ? 'כדי להמשיך, הסירו מהעגלה את הדיוקנאות שמסומנים בהודעה.' : 'התשלום ייפתח בקרוב.'}
      </p>
    </div>
  );
}
