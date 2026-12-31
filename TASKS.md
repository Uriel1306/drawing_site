# TASKS — SHIRA BLACK & WHITE (Local-First Plan)

> כלל עבודה: בסיום כל שלב להריץ פקודת אימות מתאימה, להציג `git diff --stat` ופלט גולמי של הבדיקות, ולעצור לאישור לפני השלב הבא.

## Phase 0 — שלד פרויקט ו-Local DX
- [ ] הקמת Monorepo/מבנה אחוד: `React + Vite + Tailwind (RTL)` + `Hono` Worker + `wrangler.toml` (D1 + R2 מקומיים) + `.dev.vars.example`.
- [ ] יצירת מיגרציית D1 ראשונית (`migrations/0001_init.sql`) + Seed ל-`site_config` (`max_figures_per_image = 5`, תמחור ופרטי עסק).
- [ ] סקריפט Seed ל-`gallery_items` שקורא מקובץ האקסל/CSV המקומי של המשתמש (ללא תמונות סטוק).
- [ ] פקודת `npm run dev` שמריצה את הכל לוקאלית ב-Windows 10.
- **Verify:** `npm run typecheck && npm run build` + `GET /api/config` ב-localhost מחזיר את ה-Seed המלא (תמחור + פרטי עסק).

## Phase 1 — מנוע משותף וטסטים (`Shared SSOT` + Upload/Storage)
- [ ] כתיבת פונקציה טהורה `calculateItemTotal()` ו-Schemas לוולידציה משותפת (תמחור + פרטי עסק).
- [ ] מימוש `POST /api/uploads` (שמירה ב-`private-orders/`, בדיקת `<= 20MB` וסוג קובץ, רישום ב-`pending_uploads`).
- [ ] כתיבת סקריפט ניקוי קבצים יתומים (`scripts/cleanup-orphans.mjs`).
- **Verify:** `vitest` עובר על `calculateItemTotal()`, גבול `max_figures = 5`, ודחיית קובץ מעל 20MB / פורמט לא נתמך.

## Phase 2 — Vision Pipeline בצד לקוח + סקריפט כיול
- [ ] המרת `HEIC` לתצוגת JPEG + יצירת Thumbnail בצד לקוח.
- [ ] שילוב `@mediapipe/tasks-vision` (`Face Landmarker` + `Object Detector`) כ-`Singleton` בתור סדרתי עם `URL.revokeObjectURL()`.
- [ ] סיווג אוטומטי (`human | pet | mixed | unknown`) + אזהרות רכות + עריכת כמות דמויות.
- [ ] יצירת `scripts/calibrate-vision.mjs` / עמוד כיול מוכן לתיקיות `approved/` ו-`rejected/`.
- **Verify:** `npm run typecheck && npm run build` + בדיקת סיווג על תמונת טסט (ללא בחירה ידנית וללא שגיאות Console).

## Phase 3 — מסכי לקוח, עגלה ו-`ConfirmDialog` (RTL + נגישות)
- [ ] עיצוב Design Tokens מונוכרומטיים, `Heebo`/`Assistant`, `dir="rtl"` ו-Logical Properties בלבד.
- [ ] בניית רכיב משותף `ConfirmDialog` (נגיש, Escape/focus trap, ללא `window.confirm`).
- [ ] בניית `/` (Hero, קרוסלה, איך זה עובד, FAQ), `/gallery`, `/order` (כולל הערת חיתוך ופרטיות), `/cart` Drawer (`ConfirmDialog` בהסרה + Sticky summary במובייל).
- **Verify:** Build נקי + סריקת קוד שאין `ml-`/`mr-`/`left-`/`right-` לא-לוגיות + Smoke check במובייל (390px) ודסקטופ (1440px).

## Phase 4 — הזמנה, `MockPaymentAdapter`, Webhook ומיילים
- [ ] מימוש `POST /api/orders` (אימות קיום קבצים ב-R2, `recompute` שרת, `config_snapshot_json`, סימון `pending_uploads`).
- [ ] מימוש `MockPaymentAdapter` (מסך תשלום דמה לוקאלי) + `POST /api/payments/webhook` (חתימה, `Idempotency`).
- [ ] מימוש `ConsoleEmailAdapter` (Thumbnail + לינק חתום ל-High-Res, רישום `email_*_status` ללא הפלת ה-Webhook, ללא כפתור וואטסאפ).
- [ ] בניית `/checkout` ו-`/order-confirmation` (מסך אישור קצר עם מספר הזמנה בלבד).
- **Verify:** טסט אוטומטי של Webhook כפול (200 OK בשתי הפעמים, מייל אחד בלבד) + שינוי מחיר/טלפון אחרי הזמנה אינו משנה הזמנה קיימת (`Snapshot`).

## Phase 5 — `/admin` מלא (4 טאבים)
- [ ] `POST /api/admin/login` / `logout` (אימייל + סיסמה מ-`.dev.vars`, `timingSafeEqual`, `HttpOnly; Secure; SameSite=Strict`, Rate Limit).
- [ ] טאב 1: הזמנות אחרונות + שינוי `fulfillment_status` (`ConfirmDialog` לפני `cancelled`/`completed`) + חיווי סטטוס מייל.
- [ ] טאב 2: צפיין High-Res לציור (זרם פרטי מאומת מ-`private-orders/` + כפתור הורדה).
- [ ] טאב 3: עורך תמחור ופרטי עסק (`PUT /api/admin/config` עם ולידציה ו-`ConfirmDialog` לפני שמירה).
- [ ] טאב 4: ניהול גלריה וקרוסלה (העלאה ל-`public-gallery/`, `sort_order`, מחיקה מ-D1 + R2 עם `ConfirmDialog`).
- **Verify:** בדיקת `401` ללא סשן על כל נתיב `/api/admin/*` ועל גישה אנונימית ל-`private-orders/*` + עריכת מחיר/טלפון + העלאה ומחיקת פריט גלריה.
