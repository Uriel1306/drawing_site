import { Page } from '../layout/Page';
import { ButtonLink } from '../ui/Button';

export const NotFoundPage = () => (
  <Page title="העמוד לא נמצא" heading="העמוד הזה לא נמצא">
    <p className="text-lg text-muted">ייתכן שהקישור ישן או שהוקלד לא נכון.</p>
    <ButtonLink to="/" className="mt-6">
      לדף הבית
    </ButtonLink>
  </Page>
);
