import { ApiRequestError } from '../api';
import { ImageError } from '../images';
import { toOrderError, waitText } from '../order/errors';

/** What to tell the studio. `conflict` replaces the general text about outdated data. */
export function adminMessage(error: unknown, conflict = 'הנתונים השתנו בינתיים. הם נטענו מחדש, בדקו ונסו שוב.'): string {
  if (error instanceof ImageError) return toOrderError(error, 0).message;
  if (!(error instanceof ApiRequestError)) return 'משהו השתבש. נסו שוב.';
  switch (error.code) {
    case 'UNAUTHORIZED':
      return 'פג תוקף החיבור. התחברו שוב ונסו שוב.';
    case 'CONFLICT':
      return conflict;
    case 'NOT_FOUND':
      return 'הפריט כבר לא קיים.';
    case 'NETWORK':
      return 'אין חיבור לשרת. בדקו את האינטרנט ונסו שוב.';
    case 'RATE_LIMITED':
      return `היו הרבה ניסיונות בזמן קצר. נסו שוב בעוד ${waitText(error.retryAfterSeconds ?? 60)}.`;
    case 'VALIDATION_FAILED':
      return 'חלק מהפרטים לא התקבלו. בדקו אותם ונסו שוב.';
    case 'FILE_TOO_LARGE':
      return 'התמונה גדולה מדי. בחרו תמונה אחרת.';
    default:
      return 'משהו השתבש בשרת. נסו שוב.';
  }
}
