import { Banner } from '../ui/feedback';

/** Set to false only after the owner (and a lawyer, for the terms and privacy pages) has approved the texts. */
const CONTENT_IS_DRAFT = true;

export const DraftNotice = () =>
  CONTENT_IS_DRAFT ? (
    <Banner tone="notice">
      <strong>טיוטה.</strong> התוכן בעמוד הזה ממתין לאישור בעלת העסק לפני ההשקה.
    </Banner>
  ) : null;

/** A detail only the owner can supply. Impossible to miss, so it cannot go live by accident. */
export const Missing = ({ children }: { children: string }) => (
  <mark className="bg-ink px-1 text-paper">[להשלמה: {children}]</mark>
);
