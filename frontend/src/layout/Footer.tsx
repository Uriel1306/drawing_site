import { NavLink } from 'react-router';
import { useSiteConfig } from '../config/SiteConfigProvider';
import { Ltr } from '../ui/BidiText';

const LINKS = [
  { to: '/faq', label: 'שאלות נפוצות' },
  { to: '/terms', label: 'תקנון' },
  { to: '/privacy', label: 'מדיניות פרטיות' },
  { to: '/accessibility', label: 'הצהרת נגישות' },
];
const linkClass = 'inline-flex min-h-11 min-w-11 items-center underline-offset-4 hover:underline';

export function Footer() {
  const contact = useSiteConfig().config?.contact;
  return (
    <footer className="mt-20 border-t border-hairline pb-[env(safe-area-inset-bottom)]">
      <div className="page-gutter mx-auto flex max-w-6xl flex-col gap-6 py-10 sm:flex-row sm:justify-between">
        <div>
          <p className="font-semibold">
            <bdi dir="ltr">SHIRA BLACK &amp; WHITE</bdi>
          </p>
          <p className="text-muted">דיוקנאות עיפרון בעבודת יד, חולון</p>
        </div>
        <ul>
          {LINKS.map(({ to, label }) => (
            <li key={to}>
              <NavLink to={to} className={`${linkClass} aria-[current=page]:font-semibold aria-[current=page]:underline`}>
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
        <ul className="min-h-22">
          {contact ? (
            <>
              <li>
                <a href={`tel:${contact.phone.replace(/[^\d+]/g, '')}`} className={linkClass}>
                  <Ltr>{contact.phone}</Ltr>
                </a>
              </li>
              <li>
                <a href={`mailto:${contact.email}`} className={linkClass}>
                  <Ltr>{contact.email}</Ltr>
                </a>
              </li>
            </>
          ) : null}
        </ul>
      </div>
    </footer>
  );
}
