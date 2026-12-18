import { useId, useState } from 'react';
import { parseInput } from '../../lib/parseNumber.js';
import FieldError from './FieldError.jsx';
import FieldNotice from './FieldNotice.jsx';
import RichText from './RichText.jsx';

function formatInput(n) {
  if (!n) return '0';
  return String(n).replace('.', ',');
}

export default function NumberField({ label, value, onChange, hint, error, notice, prefix, suffix, min = 0, max, id, integer = false }) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const [text, setText] = useState(formatInput(value));
  const [lastValue, setLastValue] = useState(value);

  // Resync the text only when the value changes from outside the field.
  if (value !== lastValue) {
    setLastValue(value);
    if (parseInput(text) !== value) setText(formatInput(value));
  }

  const describedBy = [hint && `${inputId}-hint`, notice && `${inputId}-notice`, error && `${inputId}-error`].filter(Boolean).join(' ') || undefined;

  return (
    <div className="grid content-start gap-1.5">
      <label htmlFor={inputId} className="label">{label}</label>
      {hint && <p id={`${inputId}-hint`} className="hint"><RichText text={hint} /></p>}
      <div className={`flex items-stretch overflow-hidden rounded-xl border-2 bg-surface transition-colors focus-within:border-focus ${error ? 'border-danger' : 'border-line hover:border-brand'}`}>
        {prefix && <span aria-hidden="true" className="grid place-items-center bg-surface-2 px-3 font-semibold text-muted">{prefix}</span>}
        <input
          id={inputId}
          type="text"
          inputMode={integer ? 'numeric' : 'decimal'}
          value={text}
          aria-describedby={describedBy}
          aria-invalid={error ? 'true' : undefined}
          className="tabular min-h-10 w-full min-w-0 flex-1 bg-transparent px-3 py-2 text-base text-ink outline-none"
          onChange={(e) => {
            setText(e.target.value);
            let n = parseInput(e.target.value);
            if (integer) n = Math.round(n);
            if (max !== undefined) n = Math.min(n, max);
            n = Math.max(min, n);
            // The value came from this field: keep what the user is typing and only reformat on blur.
            setLastValue(n);
            onChange(n);
          }}
          onBlur={() => setText(formatInput(value))}
        />
        {suffix && <span aria-hidden="true" className="grid place-items-center bg-surface-2 px-3 font-semibold text-muted">{suffix}</span>}
        {suffix && <span className="sr-only">{suffix}</span>}
      </div>
      <FieldNotice id={`${inputId}-notice`} notice={notice} />
      <FieldError id={`${inputId}-error`}>{error}</FieldError>
    </div>
  );
}
