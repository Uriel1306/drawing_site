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

## Phase 2 — Vision Pipeline בצד לקוח + `HEIC` דינמי + סקריפט כיול
- [ ] הוספת המרת `HEIC`/`HEIF` מותנית בטעינה דינמית (`import()`) לפי MIME או סיומת קובץ (`.heic`/`.heif`) + יצירת Thumbnail (הרבה מתחת ל-100KB) ו-JPEG `order_display` ל-`HEIC` ב-`frontend/`.
- [ ] שילוב `@mediapipe/tasks-vision` (`Face Landmarker` + `Object Detector`) כ-`Singleton` בתור סדרתי עם `URL.revokeObjectURL()`.
- [ ] סיווג אוטומטי (`human | pet | mixed | unknown`) + אזהרות רכות + עריכת כמות דמויות.
- [ ] יצירת `scripts/calibrate-vision.mjs` / עמוד כיול מוכן לתיקיות `approved/` ו-`rejected/`.
- **Verify:** `npm run typecheck && npm run build` + בדיקת סיווג על תמונת טסט (כולל `HEIC` בדסקטופ, ללא בחירה ידנית וללא שגיאות Console).

## Phase 3 — מסכי לקוח, עגלה ו-`ConfirmDialog` (RTL + נגישות)
- [ ] עיצוב Design Tokens מונוכרומטיים, `Heebo`/`Assistant`, `dir="rtl"` ו-Logical Properties בלבד.
- [ ] בניית רכיב משותף `ConfirmDialog` (נגיש, Escape/focus trap, ללא `window.confirm`).
- [ ] בניית `/` (Hero, קרוסלה, איך זה עובד, FAQ), `/gallery`, `/order` (כולל הערת חיתוך ופרטיות), `/cart` Drawer (`ConfirmDialog` בהסרה + Sticky summary במובייל).
- **Verify:** Build נקי + סריקת קוד שאין `ml-`/`mr-`/`left-`/`right-` לא-לוגיות + Smoke check במובייל (390px) ודסקטופ (1440px).

## Phase 4 — הזמנה, `MockPaymentAdapter`, Webhook ומיילים
- [ ] מימוש `POST /api/orders` (אימות קיום קבצים ב-R2, `recompute` שרת, `config_snapshot_json`, סימון `pending_uploads`).
- [ ] מימוש `MockPaymentAdapter` (מסך תשלום דמה לוקאלי) + `POST /api/payments/webhook` (חתימה, `Idempotency`).
- [ ] הערה ל-Production: תוקף דף התשלום אצל הספק האמיתי חייב לפוג הרבה לפני חלון 30 היום לניקוי הזמנות נטושות.
- [ ] מימוש `ConsoleEmailAdapter` (Thumbnail מוטמע `CID` + לינק `HMAC` חתום ל-14 יום ל-High-Res, רישום `email_*_status` ללא הפלת ה-Webhook, ללא כפתור וואטסאפ).
- [ ] בניית `/checkout` ו-`/order-confirmation` (מסך אישור קצר עם מספר הזמנה בלבד).
- **Verify:** טסט אוטומטי של Webhook כפול (200 OK בשתי הפעמים, מייל אחד בלבד) + שינוי מחיר/טלפון אחרי הזמנה אינו משנה הזמנה קיימת (`Snapshot`).

## Phase 5 — `/admin` מלא (4 טאבים)
- [ ] `POST /api/admin/login` / `logout` (אימייל + `ADMIN_PASSWORD_HASH` מ-`.dev.vars`, `SESSION_SECRET`, `timingSafeEqual`, `HttpOnly; Secure; SameSite=Strict`, Rate Limit).
- [ ] `POST /api/admin/cleanup-orphans` (מאחורי Session) שמפעיל את פונקציית הניקוי מ-Phase 1.
- [ ] טאב 1: הזמנות אחרונות + שינוי `fulfillment_status` (`ConfirmDialog` לפני `cancelled`/`completed`) + חיווי סטטוס מייל.
- [ ] טאב 2: צפיין High-Res לציור (זרם פרטי מאומת מ-`private-orders/` + כפתור הורדה).
- [ ] טאב 3: עורך תמחור ופרטי עסק (`PUT /api/admin/config` עם ולידציה ו-`ConfirmDialog` לפני שמירה).
- [ ] טאב 4: ניהול גלריה וקרוסלה (העלאה ל-`public-gallery/`, `sort_order`, מחיקה מ-D1 + R2 עם `ConfirmDialog`).
- **Verify:** בדיקת `401` ללא סשן על כל נתיב `/api/admin/*` ועל גישה אנונימית ל-`private-orders/*` + עריכת מחיר/טלפון + העלאה ומחיקת פריט גלריה.
