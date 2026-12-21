import { Icon } from '../../../components/ui/index.js';
import { faCopy } from '../../../components/ui/icons.js';
import { useFormText } from '../../../hooks/useFormText.js';
import { formatDuration, isValidTime, windowOf } from '../../../lib/time.js';

export default function DaysTable({ days, errors = {}, onChange }) {
  const t = useFormText();
  const update = (i, patch) => onChange(days.map((d, k) => (k === i ? { ...d, ...patch } : d)));
  const firstOpen = days.find((d) => d.open);
  const copyToAll = () => onChange(days.map((d) => (d.open ? { ...d, from: firstOpen.from, to: firstOpen.to } : d)));
  const canCopy = firstOpen && isValidTime(firstOpen.from) && isValidTime(firstOpen.to);

  return (
    <fieldset className="panel">
      <legend>Dias e horários de funcionamento</legend>
      <p className="hint">Se fecha depois da meia-noite, informe o horário do dia seguinte (ex.: 02:00). Para 24 horas, use o mesmo horário na abertura e no fechamento (ex.: 07:00 e 07:00, com troca de turno às 7h).</p>
      <ul className="m-0 grid list-none gap-2 p-0">
        {days.map((d, i) => {
          const valid = isValidTime(d.from) && isValidTime(d.to);
          const error = d.open ? errors[i] : null;
          const length = valid && d.open ? windowOf({ open: d.from, close: d.to }).length : 0;
          const name = t.dayLong(i);
          return (
            <li key={i} className={`grid grid-cols-[minmax(9rem,1fr)_auto] items-center gap-x-3 gap-y-2 rounded-xl border border-line p-2.5 transition-colors sm:grid-cols-[minmax(9rem,1fr)_8.5rem_auto_8.5rem_4.5rem] ${d.open ? 'bg-surface' : 'bg-surface-2'}`}>
              <label className="flex cursor-pointer items-center gap-2.5 font-semibold">
                <input type="checkbox" className="size-5 accent-brand" checked={d.open} onChange={(e) => update(i, { open: e.target.checked })} />
                {name}
              </label>
              <span className={`text-right text-sm font-semibold sm:order-last ${d.open && !valid ? 'text-danger' : 'text-muted'}`}>
                {d.open ? (valid ? formatDuration(length) : 'Horário inválido') : 'Fechado'}
              </span>
              {d.open && (
                <div className="col-span-2 flex items-center gap-2 sm:col-span-3 sm:grid sm:grid-cols-subgrid">
                  <label className="sr-only" htmlFor={`open-${i}`}>{name}: abre às</label>
                  <input id={`open-${i}`} type="time" className="input min-h-10 py-1" value={d.from} aria-invalid={error ? 'true' : undefined} aria-describedby={error ? `day-error-${i}` : undefined} onChange={(e) => update(i, { from: e.target.value })} />
                  <span aria-hidden="true" className="text-muted">às</span>
                  <label className="sr-only" htmlFor={`close-${i}`}>{name}: fecha às</label>
                  <input id={`close-${i}`} type="time" className="input min-h-10 py-1" value={d.to} aria-invalid={error ? 'true' : undefined} aria-describedby={error ? `day-error-${i}` : undefined} onChange={(e) => update(i, { to: e.target.value })} />
                </div>
              )}
              {error && <p id={`day-error-${i}`} className="col-span-2 m-0 text-sm font-semibold text-danger sm:order-last sm:col-span-5">{error}</p>}
            </li>
          );
        })}
      </ul>
      {canCopy && (
        <button type="button" className="btn btn-ghost btn-sm w-fit" onClick={copyToAll}>
          <Icon icon={faCopy} />
          Usar o horário de {t.dayLong(days.indexOf(firstOpen)).toLowerCase()} em todos os dias abertos
        </button>
      )}
    </fieldset>
  );
}
