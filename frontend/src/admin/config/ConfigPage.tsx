import type { SiteConfig } from '@shira/shared';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ApiRequestError } from '../../api';
import { Page } from '../../layout/Page';
import { announce } from '../../ui/announcer';
import { BidiText, Ltr } from '../../ui/BidiText';
import { Button } from '../../ui/Button';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { Banner, Skeleton } from '../../ui/feedback';
import { TextField } from '../../ui/TextField';
import { fetchConfig, saveConfig } from '../api';
import { adminMessage } from '../errors';
import { Money } from '../Money';
import { useLoginRound, useSession } from '../session';
import { UnsavedGuard } from '../UnsavedGuard';
import { CleanupSection } from './CleanupSection';
import {
  detailFields,
  listChanges,
  messagesFor,
  priceFields,
  pricePreview,
  toForm,
  validateForm,
  type ConfigField,
  type ConfigForm,
} from './config-form';
import { TurnaroundField } from './TurnaroundField';

const COLUMN = 'mx-auto max-w-3xl';

/** Fields whose whole content reads from left to right. The others are Hebrew text that may contain numbers. */
const LTR_FIELDS: Record<string, { type: string; inputMode: 'tel' | 'email' }> = {
  phone: { type: 'tel', inputMode: 'tel' },
  email: { type: 'email', inputMode: 'email' },
};

const Group = ({ title, children }: { title: string; children: ReactNode }) => (
  <fieldset className="rounded-sm border border-hairline bg-surface p-4 pt-3 sm:p-6 sm:pt-4">
    <legend className="float-start mb-4 w-full text-xl font-bold">{title}</legend>
    <div className="clear-both">{children}</div>
  </fieldset>
);

const changeCount = (count: number) =>
  count === 0 ? 'אין שינויים לשמור' : count === 1 ? 'שינוי אחד שלא נשמר' : `${count} שינויים שלא נשמרו`;

/** Isolated from the words around it, and with its own numbers in the right order. */
const Value = ({ field, children }: { field: string; children: string }) =>
  field in LTR_FIELDS ? (
    <Ltr>{children}</Ltr>
  ) : (
    <bdi>
      <BidiText>{children}</BidiText>
    </bdi>
  );

function Editor({ initial }: { initial: SiteConfig }) {
  const { guard } = useSession();
  const [config, setConfig] = useState(initial);
  const [form, setForm] = useState<ConfigForm>(() => toForm(initial));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'alert' | 'notice'; text: string; outdated?: boolean } | null>(null);
  const changes = listChanges(config, form);

  function showErrors(next: Record<string, string>) {
    setErrors(next);
    const first = [...priceFields(config), ...detailFields()].find(({ name }) => next[name]);
    if (first) document.getElementById(first.name)?.focus();
  }

  function review(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setMessage(null);
    const result = validateForm(form, config);
    showErrors(result.errors);
    if (!result.update) return;
    if (changes.length === 0) setMessage({ tone: 'notice', text: 'אין שינויים לשמור.' });
    else setAsking(true);
  }

  async function save() {
    setAsking(false);
    const { update } = validateForm(form, config);
    if (!update || busy) return;
    setBusy(true);
    try {
      const saved = await guard(saveConfig(update));
      setConfig(saved);
      setForm(toForm(saved));
      setMessage({ tone: 'notice', text: 'השינויים נשמרו ומופיעים באתר.' });
    } catch (error) {
      if (error instanceof ApiRequestError && error.code === 'VALIDATION_FAILED') showErrors(messagesFor(Object.keys(error.fieldErrors), config));
      setMessage({
        tone: 'alert',
        text: adminMessage(error, 'הפרטים עודכנו בחלון אחר, ולכן לא נשמר כלום. מה שכתבתם עדיין כאן.'),
        outdated: error instanceof ApiRequestError && error.code === 'CONFLICT',
      });
    } finally {
      setBusy(false);
    }
  }

  async function loadCurrent() {
    try {
      const current = await guard(fetchConfig());
      setConfig(current);
      setForm(toForm(current));
      setErrors({});
      setMessage(null);
      announce('הפרטים העדכניים נטענו');
    } catch (error) {
      setMessage({ tone: 'alert', text: adminMessage(error), outdated: true });
    }
  }

  const setText = (name: string, value: string) => {
    setForm((previous) => ({ ...previous, [name]: value }));
    setErrors(({ [name]: _removed, ...rest }) => rest);
  };
  const common = ({ name, label, hint }: ConfigField) => ({
    id: name,
    name,
    label,
    hint,
    autoComplete: 'off',
    value: form[name] ?? '',
    error: errors[name] ?? null,
  });
  const preview = pricePreview(config, form);

  return (
    <form noValidate onSubmit={review}>
      <div className="grid gap-6">
        <Group title="מחירים">
          <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
            {priceFields(config).map((field) => {
              const size = config.pricing.sizes.find(({ id }) => field.name === `prices.${id}`);
              return (
                <TextField
                  key={field.name}
                  {...common(field)}
                  hint={
                    <>
                      {size ? (
                        <>
                          <BidiText>{size.dimensions}</BidiText>.{' '}
                        </>
                      ) : null}
                      <BidiText>{field.hint}</BidiText>
                    </>
                  }
                  inputMode="numeric"
                  dir="ltr"
                  onChange={(event) => setText(field.name, event.target.value)}
                />
              );
            })}
          </div>
          {/* Keeps its line, so typing never moves the page. */}
          <p className="mt-4 min-h-6" aria-live="polite">
            {preview ? (
              <>
                לדוגמה: {preview.label} + דמות נוספת = <Money ils={preview.totalIls} />
              </>
            ) : null}
          </p>
        </Group>
        <Group title="פרטי העסק">
          <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
            {detailFields().map((field) =>
              field.name in LTR_FIELDS ? (
                <TextField
                  key={field.name}
                  {...common(field)}
                  {...LTR_FIELDS[field.name]}
                  dir="ltr"
                  onChange={(event) => setText(field.name, event.target.value)}
                />
              ) : field.name === 'turnaroundText' ? (
                // A new key after saving or loading, because the field keeps its two numbers itself.
                <TurnaroundField key={`${field.name}-${config.updatedAt}`} {...common(field)} onText={(text) => setText(field.name, text)} />
              ) : (
                <TextField key={field.name} {...common(field)} onChange={(event) => setText(field.name, event.target.value)} />
              ),
            )}
          </div>
        </Group>
      </div>
      {/* One bar for both groups. It stays in view while either is being edited. */}
      <div className="sticky bottom-0 z-1 mt-6 border-t border-control bg-paper pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {message ? (
          <div className="mb-3">
            <Banner tone={message.tone}>
              <p>{message.text}</p>
              {message.outdated ? (
                <Button variant="secondary" className="mt-3" onClick={() => void loadCurrent()}>
                  מחיקת מה שכתבתי וטעינת הפרטים העדכניים
                </Button>
              ) : null}
            </Banner>
          </div>
        ) : null}
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <div>
            <p className="font-semibold">{changeCount(changes.length)}</p>
            <p className="text-sm text-muted">שינוי חל על הזמנות חדשות בלבד.</p>
          </div>
          <Button type="submit" aria-disabled={busy} className="max-sm:w-full sm:px-10">
            {busy ? 'שומרים…' : 'שמירת השינויים'}
          </Button>
        </div>
      </div>
      <ConfirmDialog
        open={asking}
        title="לשמור את השינויים?"
        body={
          <>
            <ul className="grid gap-2">
              {changes.map(({ field, label, from, to }) => (
                <li key={field}>
                  <span className="font-semibold text-ink">{label}</span>
                  <br />
                  <span className="break-words">
                    מ־<Value field={field}>{from}</Value> ל־
                    <span className="font-semibold text-ink">
                      <Value field={field}>{to}</Value>
                    </span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-3">השינוי יופיע באתר מיד.</p>
          </>
        }
        confirmLabel="שמירה"
        onConfirm={() => void save()}
        onClose={() => setAsking(false)}
      />
      <UnsavedGuard when={changes.length > 0} />
    </form>
  );
}

export function ConfigPage() {
  const { guard } = useSession();
  const round = useLoginRound();
  const [config, setConfig] = useState<SiteConfig | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const loaded = useRef(false);

  useEffect(() => {
    // After a new login the editor keeps its text; the server checks for outdated values when saving.
    if (loaded.current) return;
    const controller = new AbortController();
    setFailed(false);
    guard(fetchConfig(controller.signal)).then(
      (current) => {
        loaded.current = true;
        setConfig(current);
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        console.error(error);
        setFailed(true);
      },
    );
    return () => controller.abort();
  }, [guard, round, attempt]);

  return (
    <Page title="מחירים ופרטים" heading="מחירים ופרטים" headingClassName={`${COLUMN} pt-6 pb-4 text-2xl`}>
      <div className={COLUMN}>
        {config ? (
          <>
            <Editor initial={config} />
            <CleanupSection />
          </>
        ) : failed ? (
          <Banner>
            <p>הפרטים לא נטענו.</p>
            <Button variant="secondary" className="mt-3" onClick={() => setAttempt(attempt + 1)}>
              ניסיון נוסף
            </Button>
          </Banner>
        ) : (
          <div aria-busy="true" className="grid gap-6">
            <Skeleton className="h-72" />
            <Skeleton className="h-72" />
          </div>
        )}
      </div>
    </Page>
  );
}
