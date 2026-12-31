import type { SiteConfig } from '@shira/shared';
import { useEffect } from 'react';
import { useLocation } from 'react-router';
import { summarizeCart } from '../cart/resolve';
import { useCart } from '../cart/useCart';
import { CheckoutForm } from '../checkout/CheckoutForm';
import { PaymentIssue } from '../checkout/PaymentIssue';
import { openOrderStore, useOpenOrder } from '../checkout/useOpenOrder';
import { ConfigError } from '../config/ConfigError';
import { useSiteConfig } from '../config/SiteConfigProvider';
import { Page } from '../layout/Page';
import { Ltr, Price } from '../ui/BidiText';
import { ButtonLink } from '../ui/Button';
import { Banner, Skeleton } from '../ui/feedback';

function Checkout({ config, refresh }: { config: SiteConfig; refresh: () => void }) {
  const { items } = useCart();
  const openOrder = useOpenOrder();
  const location = useLocation();
  const { lines, total, hasProblems } = summarizeCart(items, config.pricing, Math.floor(Date.now() / 1000));

  if (items.length === 0) {
    return (
      <>
        <p className="text-lg">העגלה ריקה. בחרו תמונה ונתחיל.</p>
        <ButtonLink to="/order" className="mt-5">
          להזמנת דיוקן
        </ButtonLink>
      </>
    );
  }
  // Paying again for photos that already have a payment to sort out would only make it worse.
  const paidFor = openOrder?.kind === 'attention' ? (openOrderStore.load()?.itemKeys ?? []) : [];
  if (openOrder?.kind === 'attention' && items.some((item) => paidFor.includes(item.objectKeys.raw))) {
    return <PaymentIssue status={openOrder.status} />;
  }
  if (hasProblems) {
    return (
      <Banner>
        <p>חלק מהדיוקנאות בעגלה כבר לא זמינים להזמנה. הסירו אותם כדי להמשיך.</p>
        <ButtonLink to="/cart" state={{ background: location }} variant="secondary" className="mt-3">
          לעגלה
        </ButtonLink>
      </Banner>
    );
  }

  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_22rem] lg:gap-16">
      <section aria-labelledby="summary-title" className="self-start rounded-sm border border-control bg-surface p-5 lg:order-last">
        <h2 id="summary-title" className="text-xl font-bold">
          סיכום ההזמנה
        </h2>
        <ul className="mt-2">
          {lines.map(({ item, resolved }) =>
            resolved.status === 'ready' ? (
              <li key={item.objectKeys.raw} className="flex justify-between gap-4 border-b border-hairline py-3">
                <span>
                  {resolved.size.label}, מסגרת: {item.frame}, דמויות בתמונה: <Ltr>{item.selectedFiguresCount}</Ltr>
                </span>
                <Price ils={resolved.total} />
              </li>
            ) : null,
          )}
        </ul>
        <p className="flex justify-between pt-3 text-xl font-bold">
          <span>סה״כ</span>
          <Price ils={total} />
        </p>
      </section>
      <div className="grid gap-6 self-start">
        {openOrder?.kind === 'attention' ? (
          <PaymentIssue status={openOrder.status} />
        ) : openOrder?.kind === 'waiting' ? (
          <Banner tone="notice">התשלום על ההזמנה הקודמת עוד לא הושלם. אפשר לנסות שוב מכאן.</Banner>
        ) : null}
        <CheckoutForm config={config} items={items} total={total} onPriceChanged={refresh} />
      </div>
    </div>
  );
}

export function CheckoutPage() {
  const { config, failed, refresh } = useSiteConfig();
  useEffect(refresh, [refresh]);
  return (
    <Page title="פרטים ותשלום" heading="פרטים ותשלום">
      {config ? <Checkout config={config} refresh={refresh} /> : failed ? <ConfigError /> : <Skeleton className="h-96" />}
    </Page>
  );
}
