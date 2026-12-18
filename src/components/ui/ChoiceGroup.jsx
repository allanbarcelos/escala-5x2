import { useId } from 'react';
import FieldNotice from './FieldNotice.jsx';
import Icon from './Icon.jsx';
import { faCircleCheck } from './icons.js';
import RichText from './RichText.jsx';

// Radio buttons drawn as cards. Native radios keep arrow-key navigation and announcements.
const COLUMNS = { 1: '', 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-2 lg:grid-cols-3' };

export default function ChoiceGroup({ legend, name, value, onChange, options, hint, notice, columns = 1 }) {
  const id = useId();
  const describedBy = [hint && `${id}-hint`, notice && `${id}-notice`].filter(Boolean).join(' ') || undefined;
  return (
    <fieldset className="min-w-0" aria-describedby={describedBy}>
      <legend className="mb-1 text-lg font-bold">{legend}</legend>
      {hint && <p id={`${id}-hint`} className="hint mb-3"><RichText text={hint} /></p>}
      <FieldNotice id={`${id}-notice`} notice={notice} />
      <div className={`grid gap-2.5 ${COLUMNS[columns] ?? ''}`}>
        {options.map((o) => {
          const checked = String(value) === String(o.value);
          return (
            <label
              key={o.value}
              className={`flex cursor-pointer items-start gap-3 rounded-xl border-2 p-3.5 transition-colors has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus ${checked ? 'border-brand bg-brand-soft' : 'border-line bg-surface hover:border-brand'}`}
            >
              <input type="radio" name={name} value={o.value} checked={checked} onChange={() => onChange(o.value)} className="mt-1 size-4 shrink-0 accent-brand" />
              {o.icon && <Icon icon={o.icon} className={`mt-0.5 w-5 text-lg ${checked ? 'text-brand' : 'text-muted'}`} />}
              <span className="grid min-w-0 flex-1 gap-0.5">
                <span className="font-semibold">{o.label}</span>
                {o.description && <span className="text-sm text-muted"><RichText text={o.description} /></span>}
              </span>
              {checked && <Icon icon={faCircleCheck} className="mt-1 text-brand motion-safe:animate-pop" />}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
