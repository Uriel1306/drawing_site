import { Link, NavLink, useLocation } from 'react-router';
import { AccessibilityMenu } from '../a11y/AccessibilityMenu';
import { useCart } from '../cart/useCart';
import { useOverlay } from '../overlay/useOverlay';
import { ThemeToggle } from '../theme/ThemeToggle';
import { Ltr } from '../ui/BidiText';
import { buttonStyles, IconButton, iconButtonClass } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { CartIcon, CloseIcon, MenuIcon } from '../ui/icons';

// NavLink sets aria-current="page" on the current page.
const LINKS = [
  { to: '/', label: 'בית' },
  { to: '/gallery', label: 'גלריה' },
  { to: '/faq', label: 'שאלות נפוצות' },
];

const linkClass =
  'inline-flex min-h-11 min-w-11 items-center justify-center underline-offset-8 hover:underline aria-[current=page]:font-semibold aria-[current=page]:underline';

function CartLink() {
  const location = useLocation();
  const { length } = useCart().items;
  const label = length === 0 ? 'עגלה, ריקה' : length === 1 ? 'עגלה, דיוקן אחד' : `עגלה, ${length} דיוקנאות`;
  return (
    <Link to="/cart" state={{ background: location }} aria-label={label} className={`relative ${iconButtonClass}`}>
      <CartIcon />
      {length > 0 ? (
        <span
          aria-hidden="true"
          className="absolute end-0 top-0 flex h-5 min-w-5 items-center justify-center rounded-full bg-ink px-1 text-xs font-bold text-paper"
        >
          <Ltr>{length}</Ltr>
        </span>
      ) : null}
    </Link>
  );
}

// Pixels on phones: the name is part of the logo, and has to fit beside four buttons at any text size.
const Brand = () => (
  <Link to="/" className="flex min-h-11 items-center gap-1.5 font-semibold lg:gap-2" aria-label="SHIRA BLACK & WHITE, לדף הבית">
    <img src="/logo.webp" width={205} height={205} alt="" className="size-[44px] shrink-0 lg:size-[60px] dark:invert" />
    <bdi dir="ltr" className="hidden text-[13px] leading-tight whitespace-nowrap min-[360px]:block max-[374px]:in-data-[text=x-large]:hidden lg:text-lg">
      SHIRA <br className="lg:hidden" />
      BLACK &amp; WHITE
    </bdi>
  </Link>
);

function MobileMenu() {
  const menu = useOverlay('menu');
  return (
    <div className="lg:hidden">
      <IconButton label="תפריט" aria-haspopup="dialog" onClick={() => menu.open('main')}>
        <MenuIcon />
      </IconButton>
      <Dialog
        open={menu.id !== null}
        onClose={menu.close}
        labelledBy="menu-title"
        className="mx-0 mt-0 mb-auto max-h-dvh w-full max-w-none overflow-y-auto"
      >
        <div className="page-gutter pt-[env(safe-area-inset-top)] pb-6">
          <div className="flex min-h-14 items-center justify-between">
            <h2 id="menu-title" className="font-semibold">
              תפריט
            </h2>
            <IconButton label="סגירת התפריט" onClick={menu.close}>
              <CloseIcon />
            </IconButton>
          </div>
          <nav aria-label="ראשי">
            <ul>
              {LINKS.map(({ to, label }) => (
                <li key={to} className="border-t border-hairline">
                  <NavLink replace end to={to} className="flex min-h-14 items-center text-xl aria-[current=page]:font-bold">
                    {label}
                  </NavLink>
                </li>
              ))}
              <li className="border-t border-hairline pt-4">
                <NavLink replace to="/order" className={`${buttonStyles.primary} w-full text-lg`}>
                  הזמנת דיוקן
                </NavLink>
              </li>
            </ul>
          </nav>
        </div>
      </Dialog>
    </div>
  );
}

export const Header = () => (
  <header className="sticky top-0 z-10 border-b border-hairline bg-paper pt-[env(safe-area-inset-top)]">
    <div className="page-gutter mx-auto flex min-h-14 max-w-6xl items-center gap-1.5 lg:min-h-18">
      <Brand />
      <nav aria-label="ראשי" className="ms-10 hidden items-center gap-8 lg:flex">
        {LINKS.map(({ to, label }) => (
          <NavLink key={to} end to={to} className={linkClass}>
            {label}
          </NavLink>
        ))}
        <NavLink
          to="/order"
          className={`${buttonStyles.primary} underline-offset-8 aria-[current=page]:underline`}
        >
          הזמנת דיוקן
        </NavLink>
      </nav>
      <div className="ms-auto flex shrink-0">
        <ThemeToggle />
        <AccessibilityMenu />
        <CartLink />
        <MobileMenu />
      </div>
    </div>
  </header>
);
