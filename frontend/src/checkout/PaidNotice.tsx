import { Ltr } from '../ui/BidiText';
import { IconButton } from '../ui/Button';
import { CloseIcon } from '../ui/icons';
import { dismissOpenOrder, useOpenOrder } from './useOpenOrder';

/** Explains why the cart changed, when an order turns out to be paid after its tab was closed. */
export function PaidNotice() {
  const check = useOpenOrder();
  if (check?.kind !== 'paid') return null;
  return (
    <div role="status" className="border-b border-hairline bg-surface">
      <div className="page-gutter mx-auto flex max-w-6xl items-center justify-between gap-4 py-2">
        <p>
          התשלום על הזמנה <Ltr>{check.status.orderNumber}</Ltr> התקבל, תודה. הדיוקנאות שהוזמנו הוסרו מהעגלה.
        </p>
        <IconButton label="סגירת ההודעה" onClick={dismissOpenOrder}>
          <CloseIcon />
        </IconButton>
      </div>
    </div>
  );
}
