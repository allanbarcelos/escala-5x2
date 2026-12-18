import { useId } from 'react';
import FieldNotice from './FieldNotice.jsx';
import RichText from './RichText.jsx';

export default function SelectField({ label, value, onChange, options, hint, notice, id }) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const describedBy = [hint && `${fieldId}-hint`, notice && `${fieldId}-notice`].filter(Boolean).join(' ') || undefined;
  return (
    <div className="grid content-start gap-1.5">
      <label htmlFor={fieldId} className="label">{label}</label>
      {hint && <p id={`${fieldId}-hint`} className="hint"><RichText text={hint} /></p>}
      <select id={fieldId} className="input cursor-pointer" value={value} onChange={(e) => onChange(e.target.value)} aria-describedby={describedBy}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <FieldNotice id={`${fieldId}-notice`} notice={notice} />
    </div>
  );
}
