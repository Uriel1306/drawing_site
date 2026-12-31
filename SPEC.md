# SPEC — SHIRA BLACK & WHITE (MVP)

## 1. מטרה ועקרונות
החלפת האתר הקיים ב-SITE123 באתר קוד מותאם אישית למכירת דיוקנאות עיפרון בעבודת יד, עם **הרצה לוקאלית מלאה קודם** (`wrangler dev` + D1/R2 לוקאליים) ללא תלות בספקים חיצוניים בשלב הפיתוח.

- **שם העסק:** SHIRA BLACK & WHITE
- **מיקום ואיסוף:** חולון (איסוף עצמי בלבד ב-MVP — ללא שדה כתובת וללא דמי משלוח)
- **ברירות מחדל (Seed ל-`site_config`, ניתנות לעריכה מ-`/admin`):**
  - טלפון: `052-646-6930`
  - מייל סטודיו: `pencilportrait3030@gmail.com`
  - קישור וואטסאפ: `https://wa.me/972526466930`
  - זמן הכנה: `7–10 ימי עסקים`

## 2. סטאק טכנולוגי (Local-First)
- **Frontend:** React + Vite + TypeScript + Tailwind CSS (RTL)
- **Backend:** Cloudflare Worker יחיד + Hono (מגיש גם את ה-API וגם את קבצי ה-SPA)
- **DB:** Cloudflare D1 (SQLite מקומי תחת `.wrangler/state`)
- **Storage:** Cloudflare R2 עם הפרדת קידומות קשיחה:
  - `public-gallery/*` — קריאה ציבורית (גלריה וקרוסלה בלבד)
  - `private-orders/*` — פרטי לחלוטין (תמונות לקוחות; נגיש רק דרך Admin Session או קישור חתום קצר-מועד)
- **Vision (Client-Side):** `@mediapipe/tasks-vision` (`Face Landmarker` + `Object Detector`)
- **Adapters (מופרדים מאחורי ממשק):**
  - `PaymentAdapter`: לוקאלית `MockPaymentAdapter` (מסך תשלום דמה שיורה Webhook חתום ל-localhost). ב-Production יוחלף בספק ישראלי (Cardcom / Grow / Morning).
  - `EmailAdapter`: לוקאלית `ConsoleEmailAdapter` (מדפיס לטרמינל ושומר תצוגת HTML מקומית). ב-Production יוחלף בספק חיצוני (Resend / Postmark).

## 3. מקור אמת יחיד (`SITE_CONFIG_SSOT`: תמחור + פרטי עסק)
נשמר בטבלת `site_config` (שורה יחידה `id = 1`) ב-D1 וניתן לעריכה מלאה מ-`/admin` (בליווי פופ-אפ אישור לפני שמירה):
- **תמחור Seed התחלתי:**
  - `small`: "ציור קטן" | `13×18 ס״מ` | `100` ₪
  - `large`: "ציור גדול" | `A4` | `150` ₪
  - `extra_figure_fee_ils`: `50` ₪
  - `frames`: `שחור`, `לבן`, `עץ`
  - `max_figures_per_image`: `5` (ניתן לעריכה ב-`/admin` בטווח `1..20`)
- **פרטי עסק (מוצגים ב-Footer, במייל האישור ובאתר):**
  - `business_phone`: `052-646-6930`
  - `business_email`: `pencilportrait3030@gmail.com`
  - `whatsapp_url`: `https://wa.me/972526466930`
  - `turnaround_text`: `7–10 ימי עסקים`
- **נוסחת חישוב משותפת (פונקציה טהורה ללקוח ולשרת):**
  `itemTotal = basePrice(size) + extraFigureFee * (max(1, figuresCount) - 1)`
- **שמורת Snapshot (חובה):** בעת יצירת הזמנה, השרת מחשב מחדש את המחירים (מתעלם ממחיר מהלקוח) ושומר עותק קשיח (`config_snapshot_json` + שדות Snapshot ב-`order_items`). עדכון עתידי ב-`/admin` לעולם לא משנה הזמנות עבר.

## 4. סכמת מסד נתונים (D1)
6 טבלאות:
1. `site_config` (`id=1`, `sizes_json`, `frames_json`, `extra_figure_fee_ils`, `max_figures_per_image`, `business_phone`, `business_email`, `whatsapp_url`, `turnaround_text`, `updated_at`)
2. `orders` (`id`, `order_number` בפורמט `SB-2026-XXXXXX`, `payment_status`, `fulfillment_status`, פרטי לקוח, `subtotal_ils`, `total_ils`, `config_snapshot_json`, `payment_provider`, `payment_ref UNIQUE`, `email_customer_status`, `email_studio_status`, `email_last_error`, `created_at`, `paid_at`)
3. `order_items` (`id`, `order_id FK`, שדות Snapshot למידה/מסגרת/מחיר, `figures_count`, `item_total_ils`, `raw_object_key`, `thumb_object_key`, `detected_subject`, `detected_count`, `warnings_json`, `user_acknowledged_warnings`)
4. `pending_uploads` (`object_key PK`, `content_type`, `size_bytes`, `purpose`, `claimed_by_order_id`, `created_at`) — לניקוי קבצים יתומים אחרי 24 שעות
5. `gallery_items` (`id`, `title`, `alt_text`, `original_object_key`, `drawing_object_key`, `size_label`, `show_in_gallery`, `show_in_carousel`, `sort_order`, `created_at`) — Seed מקובץ האקסל/CSV של המשתמש בלבד
6. `admin_sessions` (`token_hash PK`, `email`, `expires_at`, `created_at`)

## 5. זרימת אימות וסיווג תמונה (`Zero-Click Vision`)
- **ללא בחירה ידנית של "אדם / חיית מחמד".**
- העלאה חובה (`<= 20MB`, פורמטים: `jpg, jpeg, png, webp, heic, heif`). כשל/פורמט לא נתמך/משקל חורג = **Hard Stop**.
- עיבוד סדרתי (תמונה אחת בכל פעם בתור) + `Singleton` למודלי `MediaPipe` + `URL.revokeObjectURL()` לשחרור זיכרון במובייל.
- סיווג אוטומטי ל-`human | pet | mixed | unknown`:
  - `human`: `Face Landmarker` (ספירה, מרחק עיניים בפיקסלים, זווית פנים, חדות)
  - `pet`: `Object Detector` (זיהוי חיה, יחס שטח bounding box, בהירות, חדות)
  - `mixed`: שניהם יחד
- **אזהרה רכה בלבד (Soft Warning):** איכות נמוכה מציגה אזהרה + תיבת אישור משתמש; לעולם לא חוסמת לקוח משלם.
- **מילוי אוטומטי:** מספר הדמויות מתמלא אוטומטית מהזיהוי וניתן לעריכה ידנית.
- **סקריפט כיול:** `scripts/calibrate-vision.mjs` (או עמוד HTML ייעודי) להרצה עתידית על תיקיות `approved/` ו-`rejected/` (בני אדם + חיות מחמד).

## 6. נתיבי מסכים (UI/UX, RTL ונגישות)
- **רכיב משותף `ConfirmDialog`:** פופ-אפ אישור פנימי ונגיש (ללא `window.confirm`) לכל פעולה קריטית: הסרת פריט מעגלה, מחיקת תמונה מהגלריה, שמירת שינויי מחירים/פרטי עסק, ושינוי סטטוס הזמנה ל-`cancelled` / `completed`.
- `/` — דף בית (Hero, קרוסלת עבודות נבחרות, סקשן "איך זה עובד" ב-4 צעדים, FAQ מתקפל)
- `/gallery` — גלריית עבודות מלאה + Lightbox + כפתור "הזמן דיוקן דומה"
- `/order` — קונפיגורטור פריט יחיד, העלאת תמונות חובה, הערת "ייתכן שהתמונה תיחתך מעט בהתאמה למסגרת", הערת פרטיות, כפתור הוספה לעגלה
- `/cart` (Drawer) — פירוט מחירים לכל פריט בנפרד, עריכה/מחיקה (עם `ConfirmDialog`), Sticky Summary במובייל
- `/checkout` — פרטי לקוח, איסוף עצמי מחולון בלבד, העברה ל-`PaymentAdapter` (ללא איסוף פרטי אשראי באתר)
- `/order-confirmation` — מסך אישור קצר עם מספר הזמנה בלבד (ללא כפתור וואטסאפ וללא אזור אישי)
- `/admin` (אימייל + סיסמה קבועה מ-`.dev.vars`/Secrets ב-`HttpOnly; Secure; SameSite=Strict` + `timingSafeEqual` + Rate Limit):
  1. הזמנות אחרונות + שינוי `fulfillment_status` (עם `ConfirmDialog` ל-`cancelled`/`completed`) + חיווי כשל מייל
  2. תצוגת High-Res לציור + הורדת תמונת מקור
  3. עורך תמחור ופרטי עסק (`site_config`: גדלים, מסגרות, תוספת דמות, מקס' דמויות, טלפון, מייל, קישור וואטסאפ, זמן הכנה — ולידציה + `ConfirmDialog` בשמירה)
  4. ניהול גלריה וקרוסלה (העלאה, עריכת `sort_order`, דגלי הצגה, מחיקה גם מ-R2 עם `ConfirmDialog`)

- **חוקי עיצוב ונגישות:** פלטה מונוכרומטית (`#FAFAFA`, `#111111`, `#525252` עם ניגודיות >= `4.5:1`), גופן `Heebo`/`Assistant`, `dir="rtl" lang="he"`, Tailwind Logical Properties בלבד (`ms-`/`me-`/`ps-`/`pe-`/`text-start`), `dir="ltr" tabular-nums` על מחירים/מידות/טלפונים/מיילים, קלטים `>= 16px`, `aria-label` ו-`role="alert"` לשגיאות.

## 7. שמורות API ותשלום
- **תנאי מוקדם להזמנה:** כל `raw_object_key` ו-`thumb_object_key` חייבים להיות קיימים ב-`pending_uploads` וב-R2 לפני יצירת `pending_payment`.
- **Idempotency ב-Webhook:** `POST /api/payments/webhook` מאמת חתימה; אם ההזמנה כבר `paid` מחזיר `200 OK` ללא שליחה חוזרת של מיילים.
- **כשל מייל לא מפיל Webhook:** שגיאה בשליחה נרשמת ב-`email_*_status = 'failed'` ו-`email_last_error` ב-D1, ומוצגת באדמין.
- **מיילים (ללקוח ולסטודיו):** ללא צירוף קבצי 20MB (Thumbnail + קישור חתום קצר-מועד ל-High-Res בלבד), וללא כפתור וואטסאפ.
