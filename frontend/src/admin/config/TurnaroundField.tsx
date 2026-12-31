import { useState } from 'react';
import { BidiText } from '../../ui/BidiText';
import { FieldError } from '../../ui/feedback';
import { TextField } from '../../ui/TextField';
import { formatTurnaround, parseTurnaround, type TurnaroundFields } from './turnaround';

const input = 'block min-h-12 w-18 rounded-sm border border-control bg-surface px-3 text-center text-base aria-invalid:border-danger';
const switchButton = 'min-h-11 text-sm underline underline-offset-4';

interface TurnaroundFieldProps {
  id: string;
  label: string;
  hint: string;
  value: string;
  error: string | null;
  onText: (text: string) => void;
}

/**
 * Two numbers instead of one text: a text field shows `7–10` as `10–7` inside Hebrew, while a field with a single
 * number has nothing to reorder. The value stays the same text. Anything else can still be written freely, with a
 * line that shows how it will really look. Remount it when the saved value changes.
 */
export function TurnaroundField({ id, label, hint, value, error, onText }: TurnaroundFieldProps) {
  const [fields, setFields] = useState<TurnaroundFields | null>(() => parseTurnaround(value));

  if (!fields) {
    return (
      <div>
        <TextField
          id={id}
          name={id}
          label={label}
          autoComplete="off"
          value={value}
          error={error}
          onChange={(event) => onText(event.target.value)}
          hint={
            <>
              {value.trim() ? (
                <span className="block text-ink">
                  כך זה נראה באתר: <BidiText>{value}</BidiText>
                </span>
              ) : null}
              {hint}
            </>
          }
        />
        <button
          type="button"
          className={switchButton}
          onClick={() => {
            const next = parseTurnaround(value) ?? { from: '', to: '' };
            setFields(next);
            onText(formatTurnaround(next));
          }}
        >
          כתיבה במספרים
        </button>
      </div>
    );
  }

  const describedBy = `${id}-hint${error ? ` ${id}-error` : ''}`;
  const number = (key: keyof TurnaroundFields, inputId: string, name: string) => (
    <input
      id={inputId}
      inputMode="numeric"
      dir="ltr"
      autoComplete="off"
      maxLength={3}
      aria-label={name}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy}
      value={fields[key]}
      onChange={(event) => {
        const next = { ...fields, [key]: event.target.value };
        setFields(next);
        onText(formatTurnaround(next));
      }}
      className={input}
    />
  );
  return (
    <fieldset>
      <legend className="font-semibold">{label}</legend>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <span aria-hidden="true">מ־</span>
        {number('from', id, 'ימי עסקים, מ־')}
        <span aria-hidden="true">עד</span>
        {number('to', `${id}-to`, 'ימי עסקים, עד (לא חובה)')}
        <span>ימי עסקים</span>
      </div>
      <p id={`${id}-hint`} className="mt-1 text-sm text-muted">
        {hint}
      </p>
      {error ? <FieldError id={`${id}-error`}>כתבו מספר ימים, או טווח מהקטן לגדול.</FieldError> : null}
      <button type="button" className={switchButton} onClick={() => setFields(null)}>
        כתיבה חופשית
      </button>
    </fieldset>
  );
}
