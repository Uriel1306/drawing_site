import { formatIsraeliMobile, splitNumericRuns, type ConfigSnapshot } from '@shira/shared';
import { escapeHtml } from '../lib/escape-html';
import { formatIsraelTime } from '../lib/israel-time';
import type { EmailRecipient } from './adapter';

export interface OrderMailItem {
  sizeLabel: string;
  dimensions: string;
  frame: string;
  figuresCount: number;
  totalIls: number;
  notes: string | null;
  /** Null when the thumbnail could not be read. */
  cid: string | null;
  highResUrl: string;
}

export interface OrderMail {
  orderNumber: string;
  paidAt: number;
  totalIls: number;
  receipt: { ref: string; url: string | null } | null;
  customer: { firstName: string; lastName: string | null; phone: string; email: string };
  config: ConfigSnapshot;
  items: OrderMailItem[];
}

const ltr = (text: string) => `<span dir="ltr">${escapeHtml(text)}</span>`;
/** Hebrew text from the config, with its numbers isolated: RTL would show `13×18` as `18×13`. */
const hebrew = (text: string) =>
  splitNumericRuns(text)
    .map((run) => (run.numeric ? ltr(run.text) : escapeHtml(run.text)))
    .join('');
/** The same for plain text, with the invisible isolate marks LRI and PDI. */
const plain = (text: string) =>
  splitNumericRuns(text)
    .map((run) => (run.numeric ? `\u2066${run.text}\u2069` : run.text))
    .join('');
const link = (url: string, html: string) => `<a href="${escapeHtml(url)}" style="color:#111111">${html}</a>`;
const row = (label: string, html: string) => `<p style="margin:4px 0"><strong>${label}:</strong> ${html}</p>`;

function itemHtml(item: OrderMailItem, index: number): string {
  const photo = item.cid
    ? `<img src="cid:${item.cid}" alt="התמונה לציור ${index + 1}" width="140" style="display:block;max-width:140px;height:auto">`
    : '<p>התמונה המוקטנת לא זמינה. אפשר לפתוח את הקישור.</p>';
  return `<div style="border-top:1px solid #dedede;padding:16px 0">
${photo}
<p style="margin:8px 0 4px"><strong>${hebrew(item.sizeLabel)}</strong>, ${ltr(`₪${item.totalIls}`)}</p>
<p style="margin:4px 0">${hebrew(item.dimensions)}, מסגרת: ${hebrew(item.frame)}, דמויות: ${ltr(String(item.figuresCount))}</p>
${item.notes ? `<p style="margin:4px 0;white-space:pre-line"><strong>הערה:</strong> ${escapeHtml(item.notes)}</p>` : ''}
<p style="margin:4px 0">${link(item.highResUrl, 'לתמונה בגודל מלא')} (הקישור תקף ל־${ltr('14')} יום)</p>
</div>`;
}

const itemText = (item: OrderMailItem) =>
  [
    `- ${item.sizeLabel} (${plain(item.dimensions)}), מסגרת: ${item.frame}, דמויות: ${item.figuresCount}, ₪${item.totalIls}`,
    ...(item.notes ? [`  הערה: ${item.notes}`] : []),
    `  תמונה בגודל מלא: ${item.highResUrl}`,
  ].join('\n');

/** Plain text when the provider gives no address, so there is never a dead link. */
const receiptHtml = ({ ref, url }: { ref: string; url: string | null }) => (url ? link(url, ltr(ref)) : ltr(ref));

export function renderOrderMail(recipient: EmailRecipient, order: OrderMail): { subject: string; html: string; text: string } {
  const { customer, config, items, receipt } = order;
  const phone = formatIsraeliMobile(customer.phone);
  const name = [customer.firstName, customer.lastName].filter(Boolean).join(' ');
  const forCustomer = recipient === 'customer';

  // Customer text stays out of the subject.
  const subject = forCustomer ? `ההזמנה שלכם התקבלה: ${order.orderNumber}` : `הזמנה חדשה: ${order.orderNumber}`;
  const intro = forCustomer
    ? {
        html: `שלום ${escapeHtml(customer.firstName)}, התשלום התקבל. אבדוק את התמונות, ואם משהו לא ברור מספיק לציור אצור איתכם קשר.`,
        text: `שלום ${customer.firstName}, התשלום התקבל. אבדוק את התמונות, ואם משהו לא ברור מספיק לציור אצור איתכם קשר.`,
      }
    : { html: 'התקבלה הזמנה ששולמה.', text: 'התקבלה הזמנה ששולמה.' };

  const details = forCustomer
    ? [
        row('איסוף עצמי', `${escapeHtml(config.pickupLocation)}, בתיאום מראש`),
        row('זמן הכנה', hebrew(config.contact.turnaroundText)),
        row('שאלות', `${ltr(config.contact.phone)}, ${ltr(config.contact.email)}`),
      ]
    : [
        row('לקוח', escapeHtml(name)),
        row('טלפון', ltr(phone)),
        row('מייל', ltr(customer.email)),
        row('איסוף עצמי', escapeHtml(config.pickupLocation)),
      ];

  // Mail clients may drop <html> and <body>, so direction, language and font sit on the wrapper inside.
  const html = `<!doctype html>
<html lang="he" dir="rtl">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:24px;background:#fafafa">
<div dir="rtl" lang="he" style="max-width:560px;margin:0 auto;color:#111111;font-family:Arial,sans-serif;font-size:16px;line-height:1.5">
<p style="font-weight:bold">${ltr('SHIRA BLACK & WHITE')}</p>
<h1 style="font-size:22px">${forCustomer ? 'ההזמנה שלכם התקבלה' : 'הזמנה חדשה'}</h1>
<p>${intro.html}</p>
${row('מספר הזמנה', ltr(order.orderNumber))}
${row('שולמה בתאריך', ltr(formatIsraelTime(order.paidAt)))}
${items.map(itemHtml).join('\n')}
<p style="border-top:2px solid #111111;padding-top:12px;font-size:18px"><strong>סה״כ שולם: ${ltr(`₪${order.totalIls}`)}</strong></p>
${receipt ? row('קבלה', receiptHtml(receipt)) : ''}
${details.join('\n')}
</div>
</body>
</html>`;

  const text = [
    intro.text,
    `מספר הזמנה: ${order.orderNumber}`,
    `שולמה בתאריך: ${formatIsraelTime(order.paidAt)}`,
    ...items.map(itemText),
    `סה״כ שולם: ₪${order.totalIls}`,
    ...(receipt ? [`קבלה: ${receipt.ref}${receipt.url ? ` ${receipt.url}` : ''}`] : []),
    ...(forCustomer
      ? [
          `איסוף עצמי: ${config.pickupLocation}, בתיאום מראש`,
          `זמן הכנה: ${plain(config.contact.turnaroundText)}`,
          `שאלות: ${config.contact.phone}, ${config.contact.email}`,
        ]
      : [`לקוח: ${name}`, `טלפון: ${phone}`, `מייל: ${customer.email}`]),
  ].join('\n');

  return { subject, html, text };
}
