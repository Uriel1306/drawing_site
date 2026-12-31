import type { SiteConfig } from '@shira/shared';
import { PHOTO_REVIEW } from './photo-review';

export interface FaqEntry {
  question: string;
  /** `config` is null until it loads, or if it fails to. Limits and times are never written by hand here. */
  answer: (config: SiteConfig | null) => string;
  onHome?: boolean;
}

export const FAQ: FaqEntry[] = [
  {
    question: 'איזו תמונה כדאי לשלוח?',
    answer: () =>
      'תמונה חדה שרואים בה את הפנים היטב, באור טבעי, בלי משקפי שמש או כובע שמסתירים. גם תמונה ישנה או סרוקה מתאימה, כל עוד הפנים ברורות.',
    onHome: true,
  },
  {
    question: 'כמה זמן לוקח הציור?',
    answer: (config) =>
      `${config ? config.contact.turnaroundText : 'הזמן המדויק מופיע בעמוד ההזמנה, והוא נספר'} מרגע אישור ההזמנה, לפי הגודל והמורכבות. צריכים מוקדם יותר? כתבו לי לפני שאתם מזמינים.`,
    onHome: true,
  },
  {
    question: 'המסגרת כלולה במחיר?',
    answer: (config) =>
      `כן. כל דיוקן מגיע ממוסגר, בלי תוספת תשלום.${config ? ` אפשר לבחור מסגרת בצבע ${config.pricing.frames.join(' / ')}.` : ''}`,
    onHome: true,
  },
  {
    question: 'איך מקבלים את הדיוקן?',
    answer: (config) =>
      `באיסוף עצמי, בתיאום מראש.${config ? ` מקום האיסוף: ${config.pickupLocation}.` : ''} אעדכן אתכם ברגע שהדיוקן מוכן ואחכה לכם עם ציור ארוז היטב.`,
    onHome: true,
  },
  {
    question: 'מה אם מופיעות בתמונה כמה דמויות?',
    answer: (config) =>
      `אני מציירת גם זוגות, משפחות וחיות מחמד. בהזמנה בוחרים כמה דמויות מופיעות בתמונה, וסופרים רק את מי שתרצו שאצייר.${config ? ` אפשר עד ${config.pricing.maxFiguresPerImage} דמויות בציור אחד.` : ''} לציור גדול יותר, כתבו לי ונבדוק יחד.`,
  },
  {
    question: 'אפשר לבקש תיקון?',
    answer: () => 'כן. לפני שאני מסיימת אני שולחת לכם צילום של הציור לאישור, ותיקונים קטנים בשלב הזה הם ללא עלות.',
  },
  {
    question: 'מה קורה אם התמונה לא ברורה מספיק?',
    answer: () => PHOTO_REVIEW,
    onHome: true,
  },
  {
    question: 'מי רואה את התמונה שלי?',
    answer: () => 'רק אני. התמונה נשמרת באופן פרטי ומשמשת אותי לציור בלבד. היא לא תופיע בגלריה בלי שתאשרו.',
  },
];
