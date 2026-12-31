import { Hono, type Context } from 'hono';
import { mockPaymentAdapter } from '../config/env';
import { HttpError } from '../errors';
import type { PaymentResult } from '../payments/adapter';
import type { MockPaymentAdapter, MockSession } from '../payments/mock-adapter';

type Dispatch = (request: Request, env: Env, context: Context['executionCtx']) => Response | Promise<Response>;

const ACTIONS = new Map([
  ['pay', 'תשלום מוצלח'],
  ['decline', 'הכרטיס נדחה'],
  ['cancel', 'ביטול וחזרה לאתר'],
  ['wrong-amount', 'תשלום בסכום שגוי'],
  ['late', 'תשלום אחרי שההזמנה בוטלה'],
  ['twice', 'תשלום מוצלח, הודעה כפולה מהספק'],
  ['close', 'תשלום מוצלח בלי חזרה לאתר'],
  ['lost', 'תשלום מוצלח, ההודעה מהספק אבדה'],
]);

const notFound = () => new HttpError(404, 'NOT_FOUND', 'Not found');

const page = (body: string) => `<!doctype html>
<html lang="he" dir="rtl">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>תשלום לבדיקה</title>
<style>
:root { color-scheme: light dark }
body { font: 1rem/1.5 system-ui, sans-serif; max-width: 26rem; margin: 2rem auto; padding-inline: 1rem }
button { display: block; width: 100%; min-height: 3rem; margin-block: .5rem; font: inherit; cursor: pointer }
</style>
</head>
<body>${body}</body>
</html>`;

/** The pretend provider's page. Its callbacks go through the real, signed webhook route. */
export function createMockPayment(dispatch: Dispatch) {
  async function open(env: Env, ref: string): Promise<{ adapter: MockPaymentAdapter; session: MockSession }> {
    const adapter = mockPaymentAdapter(env);
    const session = await adapter?.readSession(ref);
    if (!adapter || !session) throw notFound();
    return { adapter, session };
  }

  return new Hono<{ Bindings: Env }>()
    .get('/:ref', async (c) => {
      const ref = c.req.param('ref');
      const { session } = await open(c.env, ref);
      const buttons = [...ACTIONS].map(
        ([action, label]) => `<form method="post" action="/api/mock-payment/${ref}/${action}"><button>${label}</button></form>`,
      );
      c.header('Cache-Control', 'no-store');
      return c.html(
        page(`<h1>תשלום לבדיקה</h1><p>סביבת פיתוח בלבד. לא מתבצע חיוב ואין להזין פרטי כרטיס.</p>
<p>לתשלום: <bdi dir="ltr">₪${session.amountIls}</bdi></p>${buttons.join('')}`),
      );
    })
    .post('/:ref/:action', async (c) => {
      const { ref, action } = c.req.param();
      const { adapter, session } = await open(c.env, ref);
      if (!ACTIONS.has(action)) throw notFound();
      if (action === 'cancel') return c.redirect(session.cancelPath, 303);

      const result: PaymentResult = {
        orderId: session.orderId,
        paymentRef: `MOCK-P-${ref}`,
        amountIls: action === 'wrong-amount' ? session.amountIls + 1 : session.amountIls,
        outcome: action === 'decline' ? 'declined' : 'paid',
        ...(action !== 'decline' && { receipt: { ref: `MOCK-R-${ref.slice(0, 8)}`, url: null } }),
      };
      await adapter.saveSession(ref, { ...session, result });

      if (action === 'late') {
        await c.env.DB.prepare("UPDATE orders SET payment_status = 'cancelled' WHERE id = ? AND payment_status = 'pending_payment'")
          .bind(session.orderId)
          .run();
      }
      const callbacks = action === 'lost' ? 0 : action === 'twice' ? 2 : 1;
      for (let call = 0; call < callbacks; call += 1) {
        const { body, headers } = await adapter.signedCallback(result);
        const request = new Request(new URL('/api/payments/webhook', c.req.url), { method: 'POST', body, headers });
        const response = await dispatch(request, c.env, c.executionCtx);
        if (!response.ok) throw new Error(`The webhook answered ${response.status}`);
      }

      if (action === 'close') return c.html(page('<h1>התשלום התקבל</h1><p>אפשר לסגור את הכרטיסייה בלי לחזור לאתר.</p>'));
      return c.redirect(action === 'decline' ? session.cancelPath : session.returnPath, 303);
    });
}
