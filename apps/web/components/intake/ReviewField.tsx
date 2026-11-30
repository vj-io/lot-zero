import type { ReactNode } from 'react';
import { SourceTag } from '../Marks';

/**
 * One labelled review input with its confidence chip and low-confidence flag (FAX-R3, CHAT-R10.4).
 * The flag is text, plus an icon when `flagIcon` is set, never colour alone.
 */
export function ReviewField({
  id,
  label,
  value,
  confidence,
  edited,
  low,
  disabled,
  checkLabel = 'Check this field',
  flagIcon = false,
  error,
  hint,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  confidence: number;
  edited: boolean;
  /** the threshold: a value below it that has not been edited is flagged */
  low: number;
  disabled: boolean;
  checkLabel?: string;
  flagIcon?: boolean;
  error?: string;
  /** a standing hint under the field, announced as its description (BFD-R3 / FAX-R3) */
  hint?: ReactNode;
  onChange: (value: string) => void;
}) {
  const check = !edited && confidence < low;
  const describedBy = [check ? `${id}-hint` : '', hint ? `${id}-tip` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ');
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        <span className="flex items-center gap-2">
          {check && (
            <span className="mark-warn text-xs">
              {flagIcon && <span aria-hidden="true">≈ </span>}
              {checkLabel}
            </span>
          )}
          {edited ? <span className="tag tag-new">edited · 1.00</span> : <SourceTag text={confidence.toFixed(2)} uncertain={confidence < low} />}
        </span>
      </div>
      <input
        id={id}
        className={`field mono mt-1 ${check ? 'field-check' : ''}`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        aria-describedby={describedBy || undefined}
        aria-invalid={error ? true : undefined}
        spellCheck={false}
      />
      {check && (
        <span id={`${id}-hint`} className="sr-only">
          Low confidence {confidence.toFixed(2)}. {checkLabel}.
        </span>
      )}
      {hint && (
        <span id={`${id}-tip`} className="mt-1 block text-xs text-muted">
          {hint}
        </span>
      )}
      {error && (
        <span id={`${id}-error`} className="mark-warn mt-1 block text-xs">
          <span aria-hidden="true">✕ </span>
          {error}
        </span>
      )}
    </div>
  );
}
