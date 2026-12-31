import { useSiteConfig } from '../config/SiteConfigProvider';
import { Ltr } from '../ui/BidiText';

/** Contact details from the config, in the middle of a sentence. */
export function ContactLine() {
  const contact = useSiteConfig().config?.contact;
  if (!contact) return <>בפרטים שבתחתית העמוד</>;
  return (
    <>
      במייל{' '}
      <a href={`mailto:${contact.email}`} className="underline underline-offset-4">
        <Ltr>{contact.email}</Ltr>
      </a>{' '}
      או בטלפון <Ltr>{contact.phone}</Ltr>
    </>
  );
}
