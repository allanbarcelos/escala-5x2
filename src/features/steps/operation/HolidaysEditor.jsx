import { ChoiceGroup, Icon, TextField } from '../../../components/ui/index.js';
import { faPlus, faXmark } from '../../../components/ui/icons.js';
import FieldError from '../../../components/ui/FieldError.jsx';
import { formatDate } from '../../../lib/format.js';
import { holidaysBetween, weekdayOf } from '../../../lib/holidays.js';
import { newId } from '../../../lib/id.js';
import { useFormText } from '../../../hooks/useFormText.js';
import { MAX_CUSTOM_HOLIDAYS, MAX_HOLIDAY_NAME } from '../../../services/FormStateService.js';

const MODES = [
  {
    value: 'open',
    label: 'Abre normalmente',
    description: 'Quem trabalha no feriado ganha folga em outro dia ou recebe o dia em dobro ([Lei 605/1949, art. 9º](source:lei605)). No comércio, abrir em feriado depende da convenção coletiva.',
  },
  { value: 'closed', label: 'Fecha nos feriados', description: 'Ninguém trabalha nos feriados: o dia conta como fechado na escala.' },
];

// Holidays of the next 12 months: the national ones (read-only) and the user's own (state and
// city holidays, optional days off such as Carnival), plus whether the business opens on them.
export default function HolidaysEditor({ holidays, from, to, errors, onChange }) {
  const t = useFormText();
  const custom = holidays.custom ?? [];
  const national = holidaysBetween(from, to).filter((h) => h.national);
  const update = (id, patch) => onChange({ ...holidays, custom: custom.map((h) => (h.id === id ? { ...h, ...patch } : h)) });
  const add = () => {
    const id = newId('hol');
    onChange({ ...holidays, custom: [...custom, { id, date: '', name: '' }] });
    requestAnimationFrame(() => document.getElementById(`hol-date-${id}`)?.focus());
  };

  return (
    <fieldset className="panel">
      <legend>Feriados</legend>
      <ChoiceGroup legend="Nos feriados, a empresa…" name="holiday-mode" value={holidays.mode} onChange={(mode) => onChange({ ...holidays, mode })} options={MODES} columns={2} />
      <details className="rounded-xl border border-line bg-surface p-3">
        <summary className="cursor-pointer font-semibold">Feriados nacionais de {formatDate(from)} a {formatDate(to)} ({national.length})</summary>
        <p className="hint mt-2">Já entram na escala. Carnaval e Corpus Christi são pontos facultativos: se a sua cidade os declara feriado, adicione abaixo.</p>
        <ul className="m-0 mt-2 grid list-none gap-1 p-0 text-sm sm:grid-cols-2">
          {national.map((h) => (
            <li key={h.date} className="flex gap-2">
              <span className="tabular font-semibold">{formatDate(h.date)}</span>
              <span className="text-muted">({t.dayShort(weekdayOf(h.date)).toLowerCase()})</span>
              <span>{h.name}</span>
            </li>
          ))}
        </ul>
      </details>
      <div className="grid gap-2">
        <p className="label m-0">Feriados estaduais e municipais</p>
        <p className="hint">Ex.: aniversário da cidade, padroeiro, Consciência Negra onde já era feriado. Até {MAX_CUSTOM_HOLIDAYS}.</p>
        {custom.length > 0 && (
          <ul className="m-0 grid list-none gap-2 p-0" aria-label="Feriados estaduais e municipais">
            {custom.map((h) => (
              <li key={h.id} className="grid gap-1">
                <div className="grid items-end gap-2 rounded-lg bg-surface-2 p-2 sm:grid-cols-[11rem_1fr_auto]">
                  <div className="grid gap-1.5">
                    <label htmlFor={`hol-date-${h.id}`} className="label">Data</label>
                    <input
                      id={`hol-date-${h.id}`}
                      type="date"
                      className={`input min-h-10 py-1 ${errors[h.id] ? 'border-danger' : ''}`}
                      value={h.date}
                      aria-invalid={errors[h.id] ? 'true' : undefined}
                      aria-describedby={errors[h.id] ? `hol-error-${h.id}` : undefined}
                      onChange={(e) => update(h.id, { date: e.target.value })}
                    />
                  </div>
                  <TextField id={`hol-name-${h.id}`} label="Nome" value={h.name} maxLength={MAX_HOLIDAY_NAME} placeholder="Ex.: Aniversário da cidade" onChange={(name) => update(h.id, { name })} />
                  <button type="button" className="btn btn-ghost btn-sm min-h-10" onClick={() => onChange({ ...holidays, custom: custom.filter((x) => x.id !== h.id) })}>
                    <Icon icon={faXmark} />
                    <span>Remover<span className="sr-only"> o feriado {h.name || (h.date && formatDate(h.date))}</span></span>
                  </button>
                </div>
                <FieldError id={`hol-error-${h.id}`}>{errors[h.id]}</FieldError>
              </li>
            ))}
          </ul>
        )}
        {custom.length < MAX_CUSTOM_HOLIDAYS && (
          <button type="button" className="btn btn-ghost btn-sm w-fit" onClick={add}>
            <Icon icon={faPlus} />
            Adicionar feriado
          </button>
        )}
      </div>
    </fieldset>
  );
}
