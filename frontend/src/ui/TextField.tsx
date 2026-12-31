import type { ComponentProps } from 'react';
import { FieldError } from './feedback';

interface TextFieldProps extends Omit<ComponentProps<'input'>, 'id'> {
  id: string;
  label: string;
  optional?: boolean;
  error: string | null;
}

export function TextField({ id, label, optional = false, error, ...props }: TextFieldProps) {
  const errorId = `${id}-error`;
  return (
    <div>
      <label htmlFor={id} className="font-semibold">
        {label} {optional ? <span className="font-normal text-muted">(לא חובה)</span> : null}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        aria-required={!optional}
        className="mt-1 block min-h-12 w-full rounded-sm border border-control bg-surface px-3 text-base aria-invalid:border-danger"
        {...props}
      />
      {error ? <FieldError id={errorId}>{error}</FieldError> : null}
    </div>
  );
}
