import { useId } from 'react';
import FieldError from './FieldError.jsx';

export default function TextField({ label, value, onChange, hint, error, id, maxLength = 80, ...rest }) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const describedBy = [hint && `${fieldId}-hint`, error && `${fieldId}-error`].filter(Boolean).join(' ') || undefined;
  return (
    <div className="grid content-start gap-1.5">
      <label htmlFor={fieldId} className="label">{label}</label>
      {hint && <p id={`${fieldId}-hint`} className="hint">{hint}</p>}
      <input
        id={fieldId}
        type="text"
        className={`input ${error ? 'border-danger' : ''}`}
        value={value}
        maxLength={maxLength}
        aria-describedby={describedBy}
        aria-invalid={error ? 'true' : undefined}
        onChange={(e) => onChange(e.target.value)}
        {...rest}
      />
      <FieldError id={`${fieldId}-error`}>{error}</FieldError>
    </div>
  );
}
