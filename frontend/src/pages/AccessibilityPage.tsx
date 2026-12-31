import { ContactLine } from '../content/ContactLine';
import { DraftNotice, Missing } from '../content/draft';
import { LegalSection } from '../content/LegalSection';
import { Page } from '../layout/Page';

export const AccessibilityPage = () => (
  <Page title="הצהרת נגישות" heading="הצהרת נגישות">
    <DraftNotice />
    <LegalSection title="המטרה שלי">
      <p>חשוב לי שכל אחת ואחד יוכלו להכיר את העבודות ולהזמין דיוקן, גם עם מקלדת בלבד או עם קורא מסך.</p>
    </LegalSection>
    <LegalSection title="מה יש באתר">
      <ul className="list-disc space-y-1 ps-5">
        <li>ניווט במקלדת, סימון ברור של המיקום בדף וקישור לדילוג ישר לתוכן.</li>
        <li>כותרות, תוויות ותיאורי תמונות לקוראי מסך.</li>
        <li>הודעות שגיאה כתובות ליד השדה שצריך לתקן.</li>
        <li>תצוגה בהירה וכהה, והתאמה להעדפה של המכשיר להפחתת תנועה.</li>
      </ul>
    </LegalSection>
    <LegalSection title="הגדרות נגישות">
      <p>
        הכפתור ״הגדרות נגישות״ בראש כל עמוד מאפשר להגדיל את הטקסט, להגביר ניגודיות, לעבור לגווני אפור, להוסיף קו תחתון
        לקישורים ולעצור אנימציות. ההגדרות נשמרות רק בדפדפן שלכם, ואפשר לאפס אותן בכל רגע.
      </p>
    </LegalSection>
    <LegalSection title="מה עדיין לא נבדק">
      <p>
        <Missing>תוצאות בדיקה עם קוראי מסך ועם יועץ נגישות, ורמת ההתאמה לתקן</Missing>
      </p>
    </LegalSection>
    <LegalSection title="נתקלתם בבעיה?">
      <p>
        כתבו לי ואטפל בזה: <ContactLine />. כדאי לציין באיזה עמוד זה קרה ובאיזה מכשיר השתמשתם. אחראית נגישות:{' '}
        <Missing>שם ופרטי קשר</Missing>.
      </p>
    </LegalSection>
    <p className="mt-10 text-muted">
      עדכון אחרון: <Missing>תאריך</Missing>
    </p>
  </Page>
);
