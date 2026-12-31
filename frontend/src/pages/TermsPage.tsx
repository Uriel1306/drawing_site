import { useSiteConfig } from '../config/SiteConfigProvider';
import { ContactLine } from '../content/ContactLine';
import { DraftNotice, Missing } from '../content/draft';
import { PHOTO_REVIEW } from '../content/photo-review';
import { LegalSection } from '../content/LegalSection';
import { Page } from '../layout/Page';
import { BidiText } from '../ui/BidiText';

export function TermsPage() {
  const { config } = useSiteConfig();
  const contact = config?.contact;
  return (
    <Page title="תקנון" heading="תקנון">
      <DraftNotice />
      <LegalSection title="מי אני ומה אני מוכרת">
        <p>
          האתר מופעל על ידי <bdi dir="ltr">SHIRA BLACK &amp; WHITE</bdi>, <Missing>שם משפטי ומספר עוסק</Missing>. אני מציירת
          דיוקנאות עיפרון ביד, בהזמנה אישית, לפי תמונה שאתם שולחים.
        </p>
      </LegalSection>
      <LegalSection title="ההזמנה והמחיר">
        <p>המחיר נקבע לפי גודל הציור ומספר הדמויות שמופיעות בתמונה ושבחרתם שאצייר, ומוצג לפני התשלום. המסגרת כלולה במחיר.</p>
        <p>העבודה מתחילה אחרי שהתשלום אושר ואחרי שבדקתי שהתמונה מתאימה לציור.</p>
      </LegalSection>
      <LegalSection title="התמונה שלכם">
        <p>
          כדי שהציור ידמה למציאות נדרשת תמונה ברורה של הפנים. {PHOTO_REVIEW} ייתכן שהתמונה תיחתך מעט בהתאמה למסגרת.
        </p>
        <p>
          אם לא נמצאת תמונה חלופית מתאימה: <Missing>ביטול והחזר כספי, לפי החלטת בעלת העסק</Missing>.
        </p>
        <p>בשליחת התמונה אתם מאשרים שהיא שלכם, או שקיבלתם רשות להשתמש בה.</p>
      </LegalSection>
      <LegalSection title="זמן הכנה ואישור">
        <p>
          זמן ההכנה הוא {contact ? <BidiText>{contact.turnaroundText}</BidiText> : 'כפי שמופיע בעמוד ההזמנה'} מרגע אישור
          ההזמנה. לפני הסיום אשלח לכם צילום של הציור לאישור, ותיקונים קטנים בשלב הזה הם ללא עלות.
        </p>
        <p>הציור הוא עבודת יד ופרשנות אמנותית, ולכן הוא לא העתק מדויק של הצילום.</p>
      </LegalSection>
      <LegalSection title="איסוף">
        <p>
          איסוף עצמי, בתיאום מראש{config ? (<>: <BidiText>{config.pickupLocation}</BidiText></>) : null}.{' '}
          <Missing>כתובת האיסוף והשעות</Missing>
        </p>
      </LegalSection>
      <LegalSection title="ביטול הזמנה">
        <p>
          כל דיוקן מיוצר במיוחד בשבילכם, ולכן חלים עליו כללים מיוחדים לגבי ביטול.{' '}
          <Missing>מדיניות ביטול והחזר, אחרי בדיקה של עורך דין</Missing>
        </p>
        <p>אם הציור הגיע פגום או שונה ממה שהזמנתם, פנו אליי ונמצא פתרון.</p>
      </LegalSection>
      <LegalSection title="זכויות יוצרים">
        <p>
          הציור עצמו שלכם. זכויות היוצרים בו: <Missing>החלטה של בעלת העסק</Missing>. הציור או התמונה יפורסמו בגלריה רק
          באישורכם.
        </p>
      </LegalSection>
      <LegalSection title="יצירת קשר">
        <p>
          אפשר לפנות אליי <ContactLine />.
        </p>
      </LegalSection>
      <p className="mt-10 text-muted">
        עדכון אחרון: <Missing>תאריך</Missing>
      </p>
    </Page>
  );
}
