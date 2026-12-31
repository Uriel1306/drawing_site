import { UPLOAD_GRACE_SECONDS } from '@shira/shared';
import { ContactLine } from '../content/ContactLine';
import { DraftNotice, Missing } from '../content/draft';
import { LegalSection } from '../content/LegalSection';
import { Page } from '../layout/Page';
import { Ltr } from '../ui/BidiText';

export const PrivacyPage = () => (
  <Page title="מדיניות פרטיות" heading="מדיניות פרטיות">
    <DraftNotice />
    <LegalSection title="מי אחראית על המידע">
      <p>
        האתר מופעל על ידי <bdi dir="ltr">SHIRA BLACK &amp; WHITE</bdi>, <Missing>שם משפטי ומספר עוסק</Missing>. בכל שאלה
        על המידע שלכם אפשר לפנות אליי <ContactLine />.
      </p>
    </LegalSection>
    <LegalSection title="איזה מידע נשמר">
      <p>התמונה שאתם מעלים, הבחירות שלכם (גודל, מסגרת, מספר הדמויות בתמונה) והערות שכתבתם לציור.</p>
      <p>בהזמנה: שם, כתובת מייל ומספר טלפון. פרטי כרטיס אשראי לא נשמרים באתר.</p>
      <p>
        אתם לא חייבים למסור את המידע, אבל בלי תמונה ופרטי קשר אי אפשר להכין דיוקן ולתאם את האיסוף.
      </p>
    </LegalSection>
    <LegalSection title="למה המידע משמש">
      <p>לציור הדיוקן, ליצירת קשר לגבי ההזמנה ולתיאום האיסוף. המידע לא נמכר ולא משמש לפרסום.</p>
      <p>התמונה שלכם או הציור יופיעו בגלריה רק אם תאשרו זאת במפורש.</p>
    </LegalSection>
    <LegalSection title="מי עוד מטפל במידע">
      <p>
        האתר והתמונות מאוחסנים אצל <bdi dir="ltr">Cloudflare</bdi>, והמידע עשוי להישמר בשרתים מחוץ לישראל. התשלום ומשלוח
        המיילים ייעשו דרך ספקים חיצוניים: <Missing>שמות ספקי התשלום והמייל</Missing>.
      </p>
    </LegalSection>
    <LegalSection title="כמה זמן המידע נשמר">
      <p>
        תמונה שהועלתה ולא הוזמנה מיועדת למחיקה אחרי <Ltr>{UPLOAD_GRACE_SECONDS / 3600}</Ltr> שעות. תמונות של הזמנה שלא
        שולמה מיועדות למחיקה אחרי <Ltr>30</Ltr> יום.
      </p>
      <p>
        תמונות ופרטים של הזמנות ששולמו נשמרים <Missing>משך השמירה</Missing>.
      </p>
    </LegalSection>
    <LegalSection title="מה נשמר בדפדפן שלכם">
      <p>
        העגלה, בחירת התצוגה (בהירה או כהה) והגדרות הנגישות נשמרות בדפדפן במכשיר שלכם. בזמן תשלום נשמר גם מזהה ההזמנה, עד שהתשלום מאושר. השם, הטלפון והמייל שלכם לא נשמרים בדפדפן. בעגלה נשמר גם קישור זמני לתמונה המוקטנת, ולכן במחשב
        משותף כדאי להסיר את הדיוקן מהעגלה בסיום.
      </p>
    </LegalSection>
    <LegalSection title="הזכויות שלכם">
      <p>
        אפשר לבקש לראות את המידע שנשמר עליכם, לתקן אותו או למחוק אותו. פנו אליי <ContactLine />.
      </p>
    </LegalSection>
    <p className="mt-10 text-muted">
      עדכון אחרון: <Missing>תאריך</Missing>
    </p>
  </Page>
);
