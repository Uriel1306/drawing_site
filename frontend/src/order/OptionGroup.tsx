import type { ReactNode } from 'react';
import { FieldError } from '../ui/feedback';

interface OptionGroupProps {
  name: string;
  legend: string;
  hint?: ReactNode;
  options: { value: string; label: string; start?: ReactNode; detail?: ReactNode; end?: ReactNode }[];
  value: string | null;
  error: string | null;
  onChange: (value: string) => void;
  className?: string;
}

/** Radio buttons drawn as large tiles. */
export function OptionGroup({ name, legend, hint, options, value, error, onChange, className = '' }: OptionGroupProps) {
  const errorId = `${name}-error`;
  const hintId = `${name}-hint`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined;
  return (
    <fieldset aria-describedby={describedBy}>
      <legend className="text-xl font-bold">{legend}</legend>
      {hint ? (
        <p id={hintId} className="mt-1 text-muted">
          {hint}
        </p>
      ) : null}
      <div className={`mt-3 grid gap-3 ${className}`}>
        {options.map((option, index) => (
          <label
            key={option.value}
            className="flex min-h-14 cursor-pointer items-center justify-between gap-2 rounded-sm border border-control bg-surface px-4 py-2 hover:border-ink has-checked:border-ink has-checked:bg-ink has-checked:text-paper has-focus-visible:outline-2 has-focus-visible:outline-offset-3 has-focus-visible:outline-ink"
          >
            <input
              type="radio"
              id={index === 0 ? name : undefined}
              name={name}
              value={option.value}
              checked={option.value === value}
              aria-invalid={error ? true : undefined}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            <span className="flex items-center gap-2">
              {option.start}
              <span>
                <span className="block font-semibold">{option.label}</span>
                {option.detail}
              </span>
            </span>
            {option.end}
          </label>
        ))}
      </div>
      {error ? <FieldError id={errorId}>{error}</FieldError> : null}
    </fieldset>
  );
}
