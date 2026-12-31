import type { ComponentProps, ReactNode } from 'react';
import { FieldError } from './feedback';

interface TextFieldProps extends Omit<ComponentProps<'input'>, 'id'> {
  id: string;
  label: string;
  optional?: boolean;
  /** A short line under the field, read together with it. */
  hint?: ReactNode;
  error: string | null;
}

export function TextField({ id, label, optional = false, hint, error, ...props }: TextFieldProps) {
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined;
  return (
    <div>
      <label htmlFor={id} className="font-semibold">
        {label} {optional ? <span className="font-normal text-muted">(לא חובה)</span> : null}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        aria-required={!optional}
        className="mt-1 block min-h-12 w-full rounded-sm border border-control bg-surface px-3 text-base aria-invalid:border-danger"
        {...props}
      />
      {hint ? (
        <p id={hintId} className="mt-1 text-sm text-muted">
          {hint}
        </p>
      ) : null}
      {error ? <FieldError id={errorId}>{error}</FieldError> : null}
    </div>
  );
}
