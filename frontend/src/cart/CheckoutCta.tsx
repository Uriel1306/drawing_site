import { useId } from 'react';
import { Button, ButtonLink } from '../ui/Button';

/** The way from the cart to checkout, closed while an item cannot be ordered. */
export function CheckoutCta({ hasProblems }: { hasProblems: boolean }) {
  const id = useId();
  if (!hasProblems) {
    return (
      <ButtonLink to="/checkout" replace className="w-full">
        המשך לתשלום
      </ButtonLink>
    );
  }
  return (
    <div>
      <Button className="w-full" aria-disabled="true" aria-describedby={id}>
        המשך לתשלום
      </Button>
      <p id={id} className="mt-2 text-center text-sm text-muted">
        כדי להמשיך, הסירו מהעגלה את הדיוקנאות שמסומנים בהודעה.
      </p>
    </div>
  );
}
