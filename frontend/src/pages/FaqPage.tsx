import { DraftNotice } from '../content/draft';
import { FAQ } from '../content/faq';
import { FaqList } from '../content/FaqList';
import { Page } from '../layout/Page';

export const FaqPage = () => (
  <Page title="שאלות נפוצות" heading="שאלות נפוצות">
    <DraftNotice />
    <div className="mt-8">
      <FaqList entries={FAQ} />
    </div>
  </Page>
);
