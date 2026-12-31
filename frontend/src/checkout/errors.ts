import { ApiRequestError } from '../api';
import { waitText } from '../order/errors';

export type CheckoutError =
  | { kind: 'price' }
  /** Zero-based positions in the cart. */
  | { kind: 'items'; message: string; items: number[] }
  | { kind: 'system'; message: string; retryAt?: number };

const ITEM_MESSAGES: Partial<Record<ApiRequestError['code'], string>> = {
  ALREADY_ORDERED: 'חלק מהדיוקנאות בעגלה כבר הוזמנו. הסירו אותם מהעגלה כדי להמשיך.',
  UPLOAD_EXPIRED: 'חלק מהתמונות כבר לא זמינות. הסירו את הדיוקנאות האלה והעלו את התמונות מחדש.',
  VALIDATION_FAILED: 'חלק מהאפשרויות שבחרתם כבר לא זמינות. הסירו את הדיוקנאות האלה והוסיפו אותם מחדש.',
};

export function toCheckoutError(error: unknown, now: number): CheckoutError {
  if (!(error instanceof ApiRequestError)) return { kind: 'system', message: 'משהו השתבש אצלנו. לא בוצע חיוב, ואפשר לנסות שוב.' };

  const items = [
    ...new Set(
      Object.keys(error.fieldErrors).flatMap((field) => {
        const match = /^items\.(\d+)/.exec(field);
        return match ? [Number(match[1])] : [];
      }),
    ),
  ];
  const itemMessage = ITEM_MESSAGES[error.code];
  if (itemMessage && items.length > 0) return { kind: 'items', message: itemMessage, items };

  switch (error.code) {
    case 'PRICE_CHANGED':
      return { kind: 'price' };
    case 'NETWORK':
      return { kind: 'system', message: 'החיבור נקטע לפני המעבר לתשלום. בדקו את האינטרנט ונסו שוב. ההזמנה לא תוכפל.' };
    case 'PAYMENT_FAILED':
      return { kind: 'system', message: 'לא הצלחנו לפתוח את דף התשלום. לא בוצע חיוב, ואפשר לנסות שוב.' };
    case 'RATE_LIMITED': {
      const seconds = error.retryAfterSeconds ?? 60;
      return { kind: 'system', message: `היו הרבה ניסיונות בזמן קצר. נסו שוב בעוד ${waitText(seconds)}.`, retryAt: now + seconds };
    }
    case 'VALIDATION_FAILED':
      return { kind: 'system', message: 'חלק מהפרטים לא התקבלו. בדקו את הטופס ונסו שוב.' };
    default:
      return { kind: 'system', message: 'משהו השתבש אצלנו. לא בוצע חיוב, ואפשר לנסות שוב.' };
  }
}
