import type { OrderStatus } from '@shira/shared';
import { ContactLine } from '../content/ContactLine';
import { Ltr } from '../ui/BidiText';
import { Banner } from '../ui/feedback';

/** Money arrived that does not fit the order. Paying again would only make it worse. */
export const PaymentIssue = ({ status }: { status: OrderStatus }) => (
  <Banner>
    <p className="font-semibold">
      קיבלנו תשלום שדורש בדיקה על הזמנה <Ltr>{status.orderNumber}</Ltr>.
    </p>
    <p className="mt-1">
      אל תשלמו שוב. אבדוק ואחזור אליכם, ואפשר גם לפנות אליי <ContactLine />.
    </p>
  </Banner>
);
