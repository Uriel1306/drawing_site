# SPEC — SHIRA BLACK & WHITE (MVP)

## 1. מטרה ועקרונות
החלפת האתר הקיים ב-SITE123 באתר קוד מותאם אישית למכירת דיוקנאות עיפרון בעבודת יד, עם **הרצה לוקאלית מלאה קודם** (`npm run dev` על Windows 10) ללא תלות בספקים חיצוניים בשלב הפיתוח.

- **שם העסק:** SHIRA BLACK & WHITE
- **מיקום ואיסוף:** חולון (איסוף עצמי בלבד ב-MVP — ללא שדה כתובת וללא דמי משלוח)
- **ברירות מחדל (Seed ל-`site_config`, ניתנות לעריכה מ-`/admin`):**
  - טלפון: `052-646-6930`
  - מייל סטודיו: `pencilportrait3030@gmail.com`
  - קישור וואטסאפ: `https://wa.me/972526466930`
  - זמן הכנה: `7–10 ימי עסקים`

## 2. סטאק טכנולוגי ומבנה Monorepo (Local-First)
- **Workspaces (`npm workspaces`):**
  - `frontend/` — React + Vite + TypeScript + Tailwind CSS (RTL) + המרת `HEIC` דינמית
  - `backend/` — Hono על Cloudflare Worker (`backend/wrangler.toml`, `backend/.dev.vars.example`)
  - `shared/` — פונקציית `calculateItemTotal()`, טיפוסים וסכמות ולידציה (`Zod`) ב-`shared/src/` — מקור האמת לחוזי ה-API
  - `migrations/` — מיגרציות ו-Seed ל-D1
  - `scripts/` — `seed-gallery-from-csv.mjs` (ייבוא חד-פעמי של תמונות הגלריה מ-`shira_site/images.csv` לקבצים סטטיים)
- **Local Dev Routing:** שרת Vite מעביר `/api/*` בפרוקסי ל-`wrangler dev` (`http://127.0.0.1:8787`) כדי שעוגיות `HttpOnly; SameSite=Strict` של `/admin` יעבדו זהה לוקאלית ללא CORS פתוח.
- **DB:** Cloudflare D1 (`DB`, SQLite מקומי תחת `backend/.wrangler/state`).
- **Storage:** Cloudflare R2 (`STORAGE`) עם הפרדת קידומות קשיחה:
  - `public-gallery/*` — קריאה ציבורית (גלריה וקרוסלה בלבד)
  - `private-orders/*` — פרטי לחלוטין (תמונות לקוחות; נגיש רק דרך Admin Session או קישור חתום מוגבל בזמן)
- **חתימת קישורים פרטיים ב-R2 (ללא `aws4fetch` / S3 Presigned URLs):**
  - ה-Worker מנפיק ומאמת קישורים חתומים ב-`HMAC-SHA256` דרך Web Crypto (`crypto.subtle`) עם `MEDIA_SIGNING_SECRET`:
    `GET /api/media/private/:key?exp=<unix>&sig=<hex>`
  - חובה לבדוק: תוקף (`exp > now`), השוואת חתימה בזמן קבוע, וקידומת `private-orders/` בלבד (למניעת path traversal), ואז להזרים ישירות מ-`env.STORAGE.get(key)`.
- **Adapters (מופרדים מאחורי ממשק):**
  - `PaymentAdapter`: לוקאלית `MockPaymentAdapter` (מסך תשלום דמה שיורה Webhook חתום ל-localhost). ב-Production יוחלף בספק ישראלי (Cardcom / Grow / Morning).
  - `EmailAdapter`: לוקאלית `ConsoleEmailAdapter` (מדפיס לטרמינל ושומר תצוגת HTML מקומית). ב-Production יוחלף בספק חיצוני (Resend / Postmark).

## 3. מקור אמת יחיד (`SITE_CONFIG_SSOT`: תמחור + פרטי עסק)
נשמר בטבלת `site_config` (שורה יחידה `id = 1`) ב-D1 וניתן לעריכה מלאה מ-`/admin` (בליווי `ConfirmDialog` לפני שמירה). ב-API ובסכמות `shared/` השדות מחולקים לוגית ל-`pricing` ול-`contact`:
- **תמחור Seed התחלתי:**
  - `small`: "ציור קטן" | `13×18 ס״מ` | `100` ₪
  - `large`: "ציור גדול" | `A4` | `150` ₪
  - `extra_figure_fee_ils`: `50` ₪
  - `frames`: `שחור`, `לבן`, `עץ`
  - `max_figures_per_image`: `5` (ניתן לעריכה ב-`/admin` בטווח `1..20`)
- **פרטי עסק:**
  - `business_phone`: `052-646-6930`
  - `business_email`: `pencilportrait3030@gmail.com`
  - `whatsapp_url`: `https://wa.me/972526466930`
  - `turnaround_text`: `7–10 ימי עסקים`
- **נוסחת חישוב משותפת (`shared/`):**
  `itemTotal = basePrice(size) + extraFigureFee * (max(1, figuresCount) - 1)`
- **שמורת Snapshot (חובה):** בעת יצירת הזמנה, השרת מחשב מחדש את המחירים (מתעלם ממחיר מהלקוח) ושומר עותק קשיח (`config_snapshot_json` + שדות Snapshot ב-`order_items`). עדכון עתידי ב-`/admin` לא משנה הזמנות עבר.

## 4. סכמת מסד נתונים (D1)
8 טבלאות:
1. `site_config` (`id=1`, `sizes_json`, `frames_json`, `extra_figure_fee_ils`, `max_figures_per_image`, `business_phone`, `business_email`, `whatsapp_url`, `turnaround_text`, `updated_at`)
2. `orders` (`id`, `order_number` בפורמט `SB-2026-XXXXXX`, `payment_status`, `fulfillment_status`, פרטי לקוח, `subtotal_ils`, `total_ils`, `config_snapshot_json`, `payment_provider`, `payment_ref UNIQUE`, `payment_session_ref`, `payment_issue` (סימון תשלום חריג לטיפול ידני), `receipt_ref`, `receipt_url`, `request_hash`, `created_at`, `paid_at`)
   - `payment_status`: `pending_payment` / `paid` / `failed` / `cancelled` (`failed` אינו בשימוש ב-MVP: כרטיס שנדחה משאיר את ההזמנה ב-`pending_payment` לניסיון נוסף)
   - `fulfillment_status`: `new` / `in_progress` / `awaiting_approval` / `ready_for_pickup` / `completed` / `cancelled`
   - פרטי לקוח: `customer_first_name`, `customer_email`, `customer_phone` (חובה); `customer_last_name` (רשות); `customer_notes` נשאר ריק — ההערות הן לכל דיוקן
3. `order_items` (`id`, `order_id FK`, שדות Snapshot למידה/מסגרת/מחיר, `figures_count`, `item_total_ils`, `raw_object_key`, `display_object_key` (זהה ל-raw כשאינו `HEIC`), `thumb_object_key`, `item_notes` — הערת הלקוח לציור, עד `MAX_ITEM_NOTES_LENGTH` תווים)
4. `pending_uploads` (`object_key PK`, `content_type`, `size_bytes`, `purpose`: `order_raw` / `order_display` / `order_thumb`, `claimed_by_order_id`, `created_at`) — קבצים שלא שויכו להזמנה תוך 48 שעות אינם קבילים להזמנה ונמחקים בניקוי יתומים
5. `gallery_items` (`id`, `title`, `alt_text`, `original_object_key`, `drawing_object_key`, `size_label`, `show_in_gallery`, `show_in_carousel`, `sort_order`, `created_at`) — פריטים שינוהלו מ-`/admin`. עד Phase 5 הגלריה והקרוסלה מוצגות מקבצים סטטיים (`frontend/public/gallery/`) שיובאו מקובץ ה-CSV של בעלת העסק בלבד
6. `admin_sessions` (`token_hash PK`, `email`, `expires_at`, `created_at`)
7. `rate_limits` (`key PK`, `window_start`, `count`) — הגבלת קצב (התחברות אדמין, העלאות, הזמנות ובדיקת סטטוס)
8. `order_emails` (`order_id` + `recipient PK`: `customer` / `artist`, `status`, `attempts`, `next_retry_at`, `last_error`, `sent_at`) — מעקב נפרד לכל נמען

## 5. עיבוד תמונה בצד לקוח (`HEIC` + Thumbnail)
- העלאה חובה (`<= 20MB`, פורמטים: `jpg, jpeg, png, webp, heic, heif`). כשל/פורמט לא נתמך/משקל חורג = **Hard Stop**.
- **`HEIC`/`HEIF`:** מזוהה לפי **MIME type או סיומת קובץ** (ב-Windows ה-MIME עשוי להגיע ריק). קודם מנסים פענוח מובנה בדפדפן; רק אם נכשל נטענת ספריית הפענוח ב-`import()` דינמי.
- **כיוון (`EXIF`):** מנורמל בפענוח הדפדפן ובציור ל-canvas.
- **תוצרים:**
  - `order_raw` — קובץ המקור, ללא שינוי.
  - `order_display` — JPEG מפוענח עד 20MB, נוצר רק ל-`HEIC`/`HEIF`. ב-`JPEG`/`PNG`/`WEBP` הוא זהה ל-raw ואינו מועלה שוב.
  - `order_thumb` — JPEG קטן מ-`102399` בייט, בלולאת הקטנה חסומה של איכות ומידות.
- עיבוד סדרתי (תמונה אחת בכל פעם) ושחרור כל `objectURL` ב-`finally`, גם בשגיאה ובביטול.
- **מספר הדמויות נבחר ידנית בלבד** (`1..max_figures_per_image`, דינמי מה-config). אין ספירה או ניחוש אוטומטיים.
- התאמת התמונה לציור נבדקת ידנית ב-`/admin` אחרי התשלום (§6).

## 6. נתיבי מסכים (UI/UX, RTL ונגישות)
- **רכיב משותף `ConfirmDialog`:** פופ-אפ אישור פנימי ונגיש (ללא `window.confirm`) לכל פעולה קריטית: הסרת פריט מעגלה, מחיקת תמונה מהגלריה, שמירת שינויי מחירים/פרטי עסק, ושינוי סטטוס הזמנה ל-`cancelled` / `completed`.
- `/` — דף בית (Hero עם כפתור הזמנה ושורת הצעה מה-config, קרוסלת עבודות נבחרות, סקשן "איך זה עובד" ב-4 צעדים, FAQ מתקפל לצד כרטיס הזמנה, ובמובייל פס הזמנה דביק אחרי גלילה מעבר ל-Hero)
- `/gallery` — זוגות "צילום מקורי" / "דיוקן בעיפרון" + Lightbox ללא חיתוך (בלי זום ומחוות) + כפתור "להזמנת דיוקן דומה"; ללא חיפוש, סינון או שמות לעבודות
- `/order` — קונפיגורטור פריט יחיד, העלאת תמונות חובה, הערת "ייתכן שהתמונה תיחתך מעט בהתאמה למסגרת", הערת פרטיות, הערות לציור (רשות, לכל דיוקן בנפרד), כפתור הוספה לעגלה. התמונה מועלית רק בלחיצה על הכפתור. השאלה "כמה דמויות מופיעות בתמונה?" סופרת רק את מי שהלקוח רוצה בציור. ליד ההעלאה מובהר שהתמונה נבדקת ידנית אחרי התשלום וייתכן שתידחה ותתבקש אחרת (אותו נוסח ב-`/faq` וב-`/terms`)
- `/cart` (Drawer) — פירוט מחירים לכל פריט בנפרד, מחיקה (עם `ConfirmDialog`), ללא עריכת פריט, Sticky Summary במובייל. נשמרת ב-`localStorage` ללא מחירים וללא קבצים; פריט שתמונתו פגה (48 שעות) או שהאפשרות שלו הוסרה מה-config לא נכלל בסכום וחוסם מעבר לתשלום
- תפריט נגישות בכותרת (ללא ספק חיצוני): גודל טקסט, ניגודיות גבוהה, גווני אפור, קו תחתון לקישורים, עצירת אנימציות ואיפוס; נשמר ב-`localStorage`
- `/faq`, `/privacy`, `/terms`, `/accessibility` — עמודי מידע בעברית, מסומנים כטיוטה עד אישור בעלת העסק
- `/checkout` — פרטי לקוח (שם פרטי, נייד ישראלי, מייל; שם משפחה רשות), אישור תקנון חובה, איסוף עצמי מחולון בלבד, העברה ל-`PaymentAdapter` (ללא איסוף פרטי אשראי באתר)
- `/order-confirmation` — מצב המתנה עד שהשרת מאשר את התשלום, ואז מסך אישור קצר עם מספר הזמנה, סכום ואסמכתת קבלה. אחרי 40 שניות ללא אישור מוצג "בדיקה מחדש" והעגלה נשמרת (ללא כפתור וואטסאפ וללא אזור אישי)
- `/admin` (אימייל + סיסמה קבועה מ-`.dev.vars`/Secrets ב-`HttpOnly; SameSite=Strict` + `timingSafeEqual` + Rate Limit):
  - **דגל `Secure` בעוגיית הסשן:** מופעל תמיד ב-Production, ומוסר רק כשמוגדר במפורש `ENVIRONMENT=local` ב-`backend/.dev.vars` והבקשה אינה `https:` (מאפשר בדיקה מהטלפון על HTTP ברשת הביתית `192.168.1.x` בלי לפתוח פרצה ב-Production).
  1. הזמנות אחרונות + שינוי `fulfillment_status` (עם `ConfirmDialog` ל-`cancelled`/`completed`) + חיווי כשל מייל
  2. בדיקת תמונות אחרי תשלום (רק להזמנות עם `payment_status = 'paid'`):
     - Thumbnail לכל פריט, פתיחת High-Res (`display_object_key`) והורדת המקור (`raw_object_key`) דרך `/api/media/private/*`. השרת מנפיק קישורי `HMAC` חדשים ל-15 דקות בכל צפייה בהזמנה; קישור שפג — ההזמנה נטענת מחדש פעם אחת.
     - יצירת קשר עם הלקוח בלחיצה אחת לבקשת תמונה ברורה יותר: מייל ו-WhatsApp עם טקסט מוכן הכולל את מספר ההזמנה `SB-...`, וטלפון (`tel:` אינו תומך בטקסט, ולכן מספר ההזמנה מוצג לידו). הכפתורים באדמין בלבד.
     - קישורי `wa.me` חייבים לנרמל טלפון ישראלי: `05x...` -> `9725...`, ספרות בלבד.
     - בזמן המתנה לתמונה חלופית האדמין מעביר ידנית ל-`fulfillment_status = 'awaiting_approval'` הקיים (ללא ערך enum חדש).
     - אין ב-MVP פורטל להעלאה חוזרת על ידי הלקוח (v2, אחרי ההשקה).
  3. עורך תמחור ופרטי עסק (`site_config`: גדלים, מסגרות, תוספת דמות, מקס' דמויות, טלפון, מייל, קישור וואטסאפ, זמן הכנה — ולידציה + `ConfirmDialog` בשמירה)
  4. ניהול גלריה וקרוסלה (העלאה, עריכת `sort_order`, דגלי הצגה, מחיקה גם מ-R2 עם `ConfirmDialog`)

- **חוקי עיצוב ונגישות:** פלטה מונוכרומטית (`#FAFAFA`, `#111111`, `#525252` עם ניגודיות >= `4.5:1`), גופן `Heebo`/`Assistant`, `dir="rtl" lang="he"`, Tailwind Logical Properties בלבד (`ms-`/`me-`/`ps-`/`pe-`/`text-start`), `dir="ltr" tabular-nums` על מחירים/מידות/טלפונים/מיילים, קלטים `>= 16px`, `aria-label` ו-`role="alert"` לשגיאות.

## 7. שמורות API ותשלום
- **תנאי מוקדם להזמנה:** כל `raw_object_key`, `display_object_key` ו-`thumb_object_key` חייבים להיות קיימים ב-`pending_uploads` וב-R2 לפני יצירת `pending_payment`.
- **כמות דמויות:** שדה הכמות היחיד בכל פריט ב-`POST /api/orders` הוא `selectedFiguresCount` — הבחירה הידנית של הלקוח, מספר שלם `1..max_figures_per_image` לפי ה-config הנוכחי. הסכמה קשיחה (strict): `notes` לפריט מותר, ושדה לא מוכר נדחה ב-`VALIDATION_FAILED`. עד 20 פריטים בהזמנה. השרת מעביר אותו ל-`calculateItemTotal()` ושומר ב-`figures_count`.
- **שינוי מחיר:** אם הסכום שחושב בשרת שונה מהסכום שהוצג ללקוח — `PRICE_CHANGED`, דבר לא נשמר, והלקוח מאשר את הסכום החדש.
- **תשלום חוזר, תשלום חריג וסגירת הדף אחרי תשלום:** לפי `docs/ARCHITECTURE.md` §3 (Payment contract).
- **Idempotency ב-Webhook:** `POST /api/payments/webhook` מאמת חתימה; אם ההזמנה כבר `paid` מחזיר `200 OK` ללא שליחה חוזרת של מיילים.
- **כשל מייל לא מפיל Webhook:** שגיאה בשליחה נרשמת ב-`order_emails` לכל נמען בנפרד. משימה מתוזמנת מנסה שוב במשך 24 שעות, ואחר כך הכשל מוצג באדמין.
- **מיילים (ללקוח ולסטודיו):** `order_thumb` (JPEG דחוס, הרבה מתחת ל-100KB) מוטמע inline (`CID`) כדי שלא יישבר בעתיד; רק ה-High-Res (`display_object_key`) מקושר ב-URL חתום `HMAC-SHA256` ל-14 יום, ותמיד נגיש ב-`/admin`. לעולם לא מצרפים את קובץ המקור (עד 20MB). ללא כפתור וואטסאפ.
- **ניקוי קבצים (שני מסלולים נפרדים, ללא סריקת `private-orders/`):**
  - קבצים ב-`pending_uploads` שלא שויכו להזמנה ומעל 48 שעות — נמחקים.
  - הזמנות `pending_payment` מעל 30 יום — `payment_status` עובר אטומית ל-`cancelled` וקבצי `raw` / `display` / `thumb` שלהן נמחקים (עם ניסיון חוזר אם המחיקה נכשלה).
