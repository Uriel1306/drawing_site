import { toWhatsAppNumber, type AdminOrder, type FulfillmentStatus } from '@shira/shared';

export interface ContactMessage {
  id: 'received' | 'photo' | 'ready' | 'free';
  label: string;
  subject: string;
  text: string;
}

interface MessageOrder {
  orderNumber: string;
  customer: Pick<AdminOrder['customer'], 'firstName'>;
  snapshot: Pick<AdminOrder['snapshot'], 'pickupLocation'>;
}

/** Ready texts for the moments the studio writes to a customer. They can be edited before sending. */
export function contactMessages({ orderNumber, customer, snapshot }: MessageOrder): ContactMessage[] {
  const hello = `שלום ${customer.firstName}, כאן SHIRA BLACK & WHITE.`;
  return [
    {
      id: 'received',
      label: 'ההזמנה התקבלה',
      subject: `ההזמנה שלכם התקבלה: ${orderNumber}`,
      text: `${hello}\nקיבלתי את הזמנה ${orderNumber} ואני מתחילה לעבור על התמונות. אעדכן אתכם כשהדיוקן יהיה מוכן.`,
    },
    {
      id: 'photo',
      label: 'בקשה לתמונה אחרת',
      subject: `צריך תמונה אחרת להזמנה ${orderNumber}`,
      text: `${hello}\nעברתי על התמונה בהזמנה ${orderNumber}, והיא לא ברורה מספיק לציור. אפשר לשלוח לי תמונה אחרת, חדה ומוארת, שרואים בה היטב את הפנים?`,
    },
    {
      id: 'ready',
      label: 'מוכן לאיסוף',
      subject: `הדיוקן שלכם מוכן: ${orderNumber}`,
      text: `${hello}\nהדיוקן מהזמנה ${orderNumber} מוכן ומחכה לכם. מקום האיסוף: ${snapshot.pickupLocation}. מתי נוח לכם לבוא?`,
    },
    {
      id: 'free',
      label: 'הודעה חופשית',
      subject: `הזמנה ${orderNumber}`,
      text: `${hello}\nבקשר להזמנה ${orderNumber}: `,
    },
  ];
}

const BY_STATUS: Partial<Record<FulfillmentStatus, ContactMessage['id']>> = {
  new: 'received',
  awaiting_approval: 'photo',
  ready_for_pickup: 'ready',
};

/** The text that fits the order now. An unpaid order never starts with one that treats it as accepted. */
export const defaultMessage = ({ paymentStatus, fulfillmentStatus }: Pick<AdminOrder, 'paymentStatus' | 'fulfillmentStatus'>): ContactMessage['id'] =>
  (paymentStatus === 'paid' && BY_STATUS[fulfillmentStatus]) || 'free';

export const whatsAppLink = (phone: string, text: string): string =>
  `https://wa.me/${toWhatsAppNumber(phone)}?text=${encodeURIComponent(text)}`;

/** `encodeURIComponent`, not URLSearchParams: mail programs show its `+` as a plus sign instead of a space. */
export const mailLink = (email: string, subject: string, text: string): string =>
  `mailto:${encodeURIComponent(email).replace('%40', '@')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text.replaceAll('\n', '\r\n'))}`;
