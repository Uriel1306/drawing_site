import { useEffect } from 'react';
import { ConfigError } from '../config/ConfigError';
import { useSiteConfig } from '../config/SiteConfigProvider';
import { Page } from '../layout/Page';
import { OrderForm } from '../order/OrderForm';
import { Skeleton } from '../ui/feedback';

export function OrderPage() {
  const { config, failed, refresh } = useSiteConfig();
  useEffect(refresh, [refresh]);
  return (
    <Page title="הזמנת דיוקן" heading="הזמנת דיוקן">
      {config ? (
        <OrderForm config={config} />
      ) : failed ? (
        <ConfigError />
      ) : (
        <div role="status" className="grid gap-10">
          <span className="sr-only">טוענים את האפשרויות…</span>
          <Skeleton className="h-44" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
      )}
    </Page>
  );
}
