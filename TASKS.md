# TASKS — SHIRA BLACK & WHITE (Local-First Plan)

> כלל עבודה: בסיום כל שלב להריץ פקודת אימות מתאימה, לעדכן `docs/HANDOFF.md`, להציג `git diff --stat` ופלט גולמי של הבדיקות, ולעצור לאישור לפני השלב הבא.

## Phase 0 — שלד Monorepo ו-Local DX
- [x] הקמת npm workspaces בשורש: `frontend/` (React + Vite + Tailwind RTL), `backend/` (Hono Worker), `shared/`.
- [x] הגדרת `backend/wrangler.toml` (D1 `DB` + R2 `STORAGE` לוקאליים) ו-`backend/.dev.vars.example` עם המפתחות: `ENVIRONMENT`, `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH`, `SESSION_SECRET`, `WEBHOOK_SECRET`, `MEDIA_SIGNING_SECRET`, `PUBLIC_BASE_URL`.
- [x] יצירת `migrations/0001_init.sql` (7 טבלאות, כולל `rate_limits`) ו-`migrations/0002_seed.sql` ל-`site_config` (`max_figures_per_image = 5`, תמחור ופרטי עסק).
- [x] יצירת שלד `scripts/seed-gallery-from-csv.mjs` המתעד את העמודות הנדרשות מקובץ האקסל/CSV (ללא תמונות סטוק).
- [x] מימוש מינימלי ל-`GET /api/health` ו-`GET /api/config` ב-`backend/` + שלד RTL ב-`frontend/` עם Vite `/api` proxy ל-`http://127.0.0.1:8787`.
- [x] חיווט סקריפטים בשורש ל-Windows 10: `dev`, `db:migrate:local`, `db:seed:local`, `typecheck`, `build`.
- **Verify:** `npm run db:migrate:local && npm run db:seed:local && npm run typecheck && npm run build` + `GET /api/config` מחזיר את ה-Seed המלא.

## Phase 1 — מנוע משותף, אחסון וחתימת `HMAC-SHA256`
- [x] כתיבת פונקציה טהורה `calculateItemTotal()` ו-Schemas לוולידציה ב-`shared/` (תמחור + פרטי עסק).
- [x] מימוש `POST /api/uploads` ב-`backend/` (שמירה ב-`private-orders/`, בדיקת `<= 20MB` וסוג קובץ לפי תוכן, `purpose`: `order_raw` / `order_display` / `order_thumb`, רישום ב-`pending_uploads`).
- [x] מימוש עזר חתימת קישורים פרטיים עם `HMAC-SHA256` (`crypto.subtle`) ונתיב `GET /api/media/private/:key?exp=...&sig=...` (בדיקת תפוגה, זמן קבוע, וקידומת `private-orders/` בלבד).
- [x] מימוש פונקציית ניקוי קבצים ב-Worker (שני המסלולים ב-`docs/ARCHITECTURE.md` §4) + unit tests. הנתיב ייחשף ב-Phase 5.
- [x] `shared/`: enums סטטוס, קבועי וסכמות העלאה, הרחבת `ERROR_CODES`.
- [x] כללי העלאה לפי `purpose` (magic bytes; `order_display`/`order_thumb` ללא HEIC; thumb `< 100KB`) + Rollback ל-R2 כשה-`INSERT` נכשל.
- [x] עזר `rate_limits` משותף (60 העלאות / 15 דקות ל-IP).
- [x] `GET /api/media/public/:key` (`public-gallery/` בלבד).
- **Verify:** `npm test && npm run typecheck && npm run build`; `vitest` מכסה Rollback, Rate Limit, ניסיונות traversal במפתחות, `calculateItemTotal()`, גבול `max_figures = 5`, דחיית קובץ חורג/פורמט לא נתמך, אימות/דחיית קישור `HMAC` פג-תוקף או מזויף, ושני מסלולי הניקוי (כולל ניסיון חוזר אחרי כשל מחיקה).

## Phase 2 — עיבוד תמונה בצד לקוח (`HEIC` + Thumbnail)
- [x] זיהוי `HEIC`/`HEIF` לפי MIME או סיומת, פענוח מובנה קודם ו-`import()` דינמי של המפענח רק בכשל.
- [x] `preparePhoto()` ב-`frontend/src/images/`: `raw` ללא שינוי, `display` JPEG ל-`HEIC` בלבד, `thumb` JPEG קטן מ-`102399` בייט, כיוון `EXIF` מנורמל.
- [x] תור סדרתי, ביטול (`AbortSignal`) ושחרור כל `objectURL` ב-`finally`.
- [x] הסרת עמודות ישנות מ-`order_items` ועדכון חוזי Phase 4–5.
- **Verify:** `npm test && npm run typecheck && npm run build` + בדיקה בדפדפן (סיבוב `EXIF`, PNG שקוף, קבלה ב-`/api/uploads`, ללא שגיאות Console).
- [ ] פענוח קובץ `.heic` אמיתי מאייפון (ממתין לקובץ לדוגמה).

## Phase 3 — מסכי לקוח, עגלה ו-`ConfirmDialog` (RTL + נגישות)
- [x] עיצוב Design Tokens מונוכרומטיים, `Heebo`/`Assistant`, `dir="rtl"` ו-Logical Properties בלבד.
- [x] בניית רכיב משותף `ConfirmDialog` (נגיש, Escape/focus trap, ללא `window.confirm`).
- [x] בניית `/` (Hero, קרוסלה, איך זה עובד, FAQ), `/gallery`, `/order` (כולל בחירה ידנית של מספר דמויות `1..maxFiguresPerImage` מה-config, הערת חיתוך ופרטיות), `/cart` Drawer (`ConfirmDialog` בהסרה + Sticky summary במובייל).
- [x] העלאה מושהית עד "הוסף לעגלה", עגלה ב-`localStorage` עם גרסה, קישור חתום ל-Thumbnail, ובדיקת RTL ב-`npm run typecheck`.
- [x] ייבוא 8 זוגות גלריה כקבצים סטטיים + טיוטות `/faq`, `/privacy`, `/terms`.
- [x] סבב תיקונים (`docs/plans/phase-3-revise.md`): ניווט וכפתורי הזמנה, חיתוך ממורכז, גלריה ללא שמות, דוגמיות צבע למסגרות, הודעת בדיקת תמונה, תפריט והצהרת נגישות.
- [ ] אישור בעלת העסק: מדיניות החזר כשאין תמונה חלופית מתאימה, פרטי אחראית נגישות, טקסטים ופרטים חסרים בעמודי המידע, בחירת גופן (`?font=heebo|assistant|rubik` ב-dev) ומחיקת `font-trial.ts`, אישור פרסום מהמצולמים בגלריה.
- **Verify:** Build נקי + סריקת קוד שאין `ml-`/`mr-`/`left-`/`right-` לא-לוגיות + Smoke check במובייל (390px) ודסקטופ (1440px).

## Phase 4 — הזמנה, `MockPaymentAdapter`, Webhook ומיילים
- [x] מימוש `POST /api/orders` (אימות קיום קבצים ב-R2, `recompute` שרת, `config_snapshot_json`, סימון `pending_uploads`). כמות דמויות: `selectedFiguresCount` בלבד, סכמה strict (`SPEC.md` §7).
- [x] מיגרציה חדשה: `order_items.item_notes` ו-`orders.payment_issue`; שדה `notes` לפריט ב-`POST /api/orders` (גבול `MAX_ITEM_NOTES_LENGTH` מ-`shared/`).
- [x] עד 20 פריטים בהזמנה (קבוע אחד ב-`shared/`, גם בעגלה), Rate Limit ליצירת הזמנות, ו-`PRICE_CHANGED` כשהסכום שהוצג השתנה.
- [x] חיבור `CheckoutCta` בעגלה ל-`/checkout`; אחרי תשלום מוסרים מהעגלה רק פריטי ההזמנה ששולמה.
- [x] תשלום חוזר: אותה עגלה — אותה הזמנה; עגלה ששונתה — ביטול מותנה (`pending_payment` בלבד) והעברת התמונות באותה טרנזקציה.
- [x] נתיב סטטוס הזמנה: לפי `id` שאינו ניתן לניחוש בלבד (לא `SB-...`), עם Rate Limit.
- [x] משימה מתוזמנת אחת (Cron, כל שעה): `cleanupOrphans()`, ניסיון חוזר למיילים, בדיקת תשלומים פתוחים, ניקוי `rate_limits`. `npm run cron:local` להרצה מקומית.
- [ ] **תנאי להשקה:** המשימה המתוזמנת רצה בפועל ב-Production.
- [x] מימוש `MockPaymentAdapter` (מסך תשלום דמה לוקאלי) + `POST /api/payments/webhook` (חתימה, `Idempotency`).
- [ ] הערה ל-Production: תוקף דף התשלום אצל הספק האמיתי חייב לפוג הרבה לפני חלון 30 היום לניקוי הזמנות נטושות.
- [x] מימוש `ConsoleEmailAdapter` (Thumbnail מוטמע `CID` + לינק `HMAC` חתום ל-14 יום ל-High-Res, רישום `email_*_status` ללא הפלת ה-Webhook, ללא כפתור וואטסאפ).
- [x] בניית `/checkout` ו-`/order-confirmation` (מסך אישור קצר עם מספר הזמנה בלבד).
- **Verify:** טסט אוטומטי של Webhook כפול (200 OK בשתי הפעמים, מייל אחד בלבד) + ביטול הזמנה במקביל ל-Webhook של תשלום אינו דורס `paid` + תשלום להזמנה מבוטלת מסומן ב-`payment_issue` + שינוי מחיר/טלפון אחרי הזמנה אינו משנה הזמנה קיימת (`Snapshot`).

## Phase 5 — `/admin` מלא (3 עמודים)
- [x] `POST /api/admin/login` / `logout` (אימייל + `ADMIN_PASSWORD_HASH` מ-`.dev.vars`, `SESSION_SECRET`, `timingSafeEqual`, `HttpOnly; Secure; SameSite=Strict`, Rate Limit).
- [x] `POST /api/admin/cleanup-orphans` (מאחורי Session): הפעלה ידנית של הניקוי שכבר רץ ב-Cron מ-Phase 4.
- [x] טאב 1: הזמנות אחרונות + שינוי `fulfillment_status` (`ConfirmDialog` לפני `cancelled`/`completed`) + חיווי סטטוס מייל ו-`payment_issue`.
- [x] טאב 2: בדיקת תמונות להזמנות `paid` לפי `SPEC.md` §6: Thumbnail, פתיחת High-Res והורדת מקור בקישורי `HMAC` שמונפקים מחדש בכל צפייה.
- [x] יצירת קשר בלחיצה אחת (מייל / טלפון / WhatsApp) עם מספר ההזמנה; `wa.me` עם נרמול `05x...` -> `9725...`, ספרות בלבד; שימוש ב-`awaiting_approval` הקיים. פורטל העלאה חוזרת ללקוח: v2.
- [x] טאב 3: עורך תמחור ופרטי עסק (`PUT /api/admin/config` עם ולידציה ו-`ConfirmDialog` לפני שמירה).
- [x] מעבר הגלריה ל-D1/R2 כמקור יחיד: מיגרציה ל-`gallery_items` (ללא כותרת, שני תיאורים, מידות), נתיב קריאה ציבורי, ייבוא הזוגות הקיימים ומחיקת הקבצים הסטטיים.
- [x] טאב 4: ניהול גלריה וקרוסלה (העלאה ל-`public-gallery/`, `sort_order`, מחיקה מ-D1 + R2 עם `ConfirmDialog`).
- [x] ניהול הזמנות: רשימה והזמנה זה לצד זה, חיפוש, ייצוא CSV, שליחת מייל מחדש, סימון תשלום חריג כטופל, ומקום איסוף מה-config.
- [ ] **תנאי להשקה:** כניסה ל-`/admin` נבדקה בתוכנית ה-Workers האמיתית (אימות הסיסמה צורך כ-40ms CPU; בתוכנית החינמית המגבלה היא 10ms).
- [ ] **תנאי להשקה:** סודות אמיתיים ל-`ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH` (`npm run admin:hash-password`), `SESSION_SECRET`, ו-`npm run gallery:import -- --remote`.
- **Verify:** בדיקת `401` ללא סשן על כל נתיב `/api/admin/*` ועל גישה אנונימית ל-`private-orders/*` + עריכת מחיר/טלפון + העלאה ומחיקת פריט גלריה.

## Phase 6 — שליחת מיילים דרך Resend
- [x] `ResendEmailAdapter` ב-`fetch` בלבד, `reply_to` לכל נמען, ובדיקת `RESEND_API_KEY` ו-`EMAIL_FROM` לפני שליחה.
- [x] הפרדה בין כשל זמני לקבוע, `retry-after`, ומפתח `Idempotency` משותף לניסיונות אוטומטיים וחדש בשליחה ידנית.
- [ ] **תנאי להשקה:** דומיין שולח מאומת ב-Resend, ומייל אמיתי נבדק ב-Gmail וב-Outlook (תמונה מוטמעת, RTL, כתובת למענה).
- **Verify:** `npm test` + `npm run typecheck`.
