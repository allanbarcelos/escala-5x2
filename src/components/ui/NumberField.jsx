import { useId, useState } from 'react';
import { parseNumber } from '../../lib/parseNumber.js';
import FieldError from './FieldError.jsx';
import FieldNotice from './FieldNotice.jsx';
import RichText from './RichText.jsx';

// `blank`: the field may stay empty (0 or null shows as empty, and clearing it gives `blankValue`),
// e.g. a salary left blank means the minimum wage.
function formatInput(n, blank) {
  if (n === null || n === undefined || (blank && n === 0)) return '';
  return String(n).replace('.', ',');
}

export default function NumberField({ label, value, onChange, hint, error, notice, prefix, suffix, min = 0, max, id, integer = false, blank = false, blankValue = 0, placeholder }) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const [text, setText] = useState(formatInput(value, blank));
  const [lastValue, setLastValue] = useState(value);
  const [invalid, setInvalid] = useState(false);

  // Resync the text only when the value changes from outside the field.
  if (value !== lastValue) {
    setLastValue(value);
    if (parseNumber(text) !== value) {
      setText(formatInput(value, blank));
      setInvalid(false);
    }
  }

  const shownError = error || (invalid ? 'Use só números, como 42, 36,5 ou 1.621,50.' : null);
  const describedBy = [hint && `${inputId}-hint`, notice && `${inputId}-notice`, shownError && `${inputId}-error`].filter(Boolean).join(' ') || undefined;

  const change = (raw) => {
    setText(raw);
    if (!raw.trim()) {
      setInvalid(false);
      // An empty field that may not stay empty keeps its value until the user types again.
      if (blank) {
        setLastValue(blankValue);
        onChange(blankValue);
      }
      return;
    }
    let n = parseNumber(raw);
    if (n === null) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    if (integer) n = Math.round(n);
    if (max !== undefined) n = Math.min(n, max);
    n = Math.max(min, n);
    // The value came from this field: keep what the user is typing and only reformat on blur.
    setLastValue(n);
    onChange(n);
  };

  return (
    <div className="grid content-start gap-1.5">
      <label htmlFor={inputId} className="label">{label}</label>
      {hint && <p id={`${inputId}-hint`} className="hint"><RichText text={hint} /></p>}
      <div className={`flex items-stretch overflow-hidden rounded-xl border-2 bg-surface transition-colors focus-within:border-focus ${shownError ? 'border-danger' : 'border-line hover:border-brand'}`}>
        {prefix && <span aria-hidden="true" className="grid place-items-center bg-surface-2 px-3 font-semibold text-muted">{prefix}</span>}
        <input
          id={inputId}
          type="text"
          inputMode={integer ? 'numeric' : 'decimal'}
          value={text}
          placeholder={placeholder}
          aria-describedby={describedBy}
          aria-invalid={shownError ? 'true' : undefined}
          className="tabular min-h-10 w-full min-w-0 flex-1 bg-transparent px-3 py-2 text-base text-ink outline-none"
          onChange={(e) => change(e.target.value)}
          onBlur={() => {
            setInvalid(false);
            setText(formatInput(value, blank));
          }}
        />
        {suffix && <span aria-hidden="true" className="grid place-items-center bg-surface-2 px-3 font-semibold text-muted">{suffix}</span>}
        {suffix && <span className="sr-only">{suffix}</span>}
      </div>
      <FieldNotice id={`${inputId}-notice`} notice={notice} />
      <FieldError id={`${inputId}-error`}>{shownError}</FieldError>
    </div>
  );
}
