import { formatIsraeliMobile, type AdminOrder } from '@shira/shared';
import { useState } from 'react';
import { announce } from '../../ui/announcer';
import { buttonStyles } from '../../ui/Button';
import { MailIcon, PhoneIcon } from '../../ui/icons';
import { Card } from '../Card';
import { copyText } from './copy-text';
import { contactMessages, defaultMessage, mailLink, whatsAppLink, type ContactMessage } from './messages';

const action = 'min-h-11 px-4';
const detail = 'inline-flex min-h-11 min-w-0 max-w-full items-center gap-2 underline-offset-4 hover:underline';

/** One text, chosen once, and three ways to send it. Starts with the text that fits the order's status. */
export function ContactActions({ order }: { order: AdminOrder }) {
  const { customer, orderNumber } = order;
  const messages = contactMessages(order);
  const [chosen, setChosen] = useState(() => defaultMessage(order));
  const [copied, setCopied] = useState(false);
  /** Shown to be copied by hand when the browser refuses. */
  const [manual, setManual] = useState(false);
  const { subject, text } = messages.find(({ id }) => id === chosen)!;

  async function copy() {
    const done = await copyText(text);
    setCopied(done);
    setManual(!done);
    if (done) announce('ההודעה הועתקה');
  }

  return (
    <Card aria-label="פנייה ללקוח" className="grid grid-cols-1 gap-3">
      <div className="flex flex-wrap items-center gap-x-8 gap-y-1">
        <a href={`tel:${customer.phone}`} aria-label={`התקשרות אל ${formatIsraeliMobile(customer.phone)}`} className={detail}>
          <PhoneIcon />
          <bdi dir="ltr" className="tabular-nums">
            {formatIsraeliMobile(customer.phone)}
          </bdi>
        </a>
        <a href={mailLink(customer.email, `הזמנה ${orderNumber}`, '')} aria-label={`מייל אל ${customer.email}`} className={detail}>
          <MailIcon />
          <bdi dir="ltr" className="truncate">
            {customer.email}
          </bdi>
        </a>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="contact-message" className="sr-only">
          נוסח ההודעה
        </label>
        <select
          id="contact-message"
          value={chosen}
          onChange={(event) => {
            setChosen(event.target.value as ContactMessage['id']);
            setCopied(false);
            setManual(false);
          }}
          className="min-h-11 rounded-sm border border-control bg-surface px-3 text-base text-ink max-sm:w-full sm:me-3 sm:min-w-52"
        >
          {messages.map(({ id, label }) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
        <a href={whatsAppLink(customer.phone, text)} target="_blank" rel="noreferrer" className={`${buttonStyles.primary} ${action} max-sm:grow`}>
          WhatsApp
        </a>
        <a href={mailLink(customer.email, subject, text)} className={`${buttonStyles.secondary} ${action} max-sm:grow`}>
          מייל
        </a>
        <button type="button" onClick={() => void copy()} className="min-h-11 min-w-28 px-2 underline underline-offset-4 max-sm:grow">
          {copied ? 'הועתק' : 'העתק הודעה'}
        </button>
      </div>
      {manual ? (
        <div>
          <label htmlFor="message-text" className="block text-muted">
            הדפדפן לא מאפשר העתקה אוטומטית. סמנו את הטקסט והעתיקו:
          </label>
          <textarea
            id="message-text"
            readOnly
            rows={3}
            value={text}
            onFocus={(event) => event.target.select()}
            className="mt-1 block w-full rounded-sm border border-control bg-surface p-3 text-base"
          />
        </div>
      ) : null}
    </Card>
  );
}
