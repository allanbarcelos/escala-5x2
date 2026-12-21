import { useId } from 'react';
import { Icon, NumberField, SelectField, TextField } from '../../../components/ui/index.js';
import { faChevronDown, faTrashCan } from '../../../components/ui/icons.js';
import { useFormText } from '../../../hooks/useFormText.js';
import { formatMoney } from '../../../lib/format.js';
import { MAX_CONTRACT_HOURS } from '../../../services/FormStateService.js';

const SEX_OPTIONS = [{ value: '', label: 'Não informar' }, { value: 'F', label: 'Feminino' }, { value: 'M', label: 'Masculino' }];

export default function EmployeeCard({ employee: e, roles, limits, open, onToggle, onChange, onRemove }) {
  const t = useFormText();
  const id = useId();
  const maxHours = limits.legalWeeklyMinutes / 60;
  const effective = Math.min(e.weeklyHours, limits.weeklyMinutes / 60);
  // 12x36 alternates working and rest days on its own: there is no fixed weekday off.
  const alternating = limits.regime?.kind === 'alternating';
  const tags = [
    e.absent && 'ausente (férias ou afastamento)',
    e.minor && 'menor de 18',
    `${String(effective).replace('.', ',')} h/semana`,
    e.salary > 0 && formatMoney(e.salary),
    !alternating && e.fixedRestDay >= 0 && `folga fixa: ${t.dayShort(e.fixedRestDay)}`,
    e.unavailableDays.some(Boolean) && `não trabalha: ${e.unavailableDays.map((u, d) => (u ? t.dayShort(d) : null)).filter(Boolean).join(', ')}`,
    e.shiftPreference !== 'any' && (e.shiftPreference === 'early' ? 'prefere abrir' : 'prefere fechar'),
  ].filter(Boolean);

  return (
    <li className={`rounded-xl border border-line ${e.absent ? 'bg-surface-2' : 'bg-surface'}`}>
      <h4 className="m-0">
        <button
          type="button"
          id={`${id}-head`}
          aria-expanded={open}
          aria-controls={`${id}-body`}
          onClick={onToggle}
          className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-xl px-4 py-3 text-left hover:bg-surface-2"
        >
          <span className="font-bold">{e.name || 'Sem nome'}</span>
          <span className="flex flex-1 flex-wrap gap-1.5">
            {tags.map((tag) => <span key={tag} className="badge bg-surface-2 font-medium text-muted">{tag}</span>)}
          </span>
          <Icon icon={faChevronDown} className={`text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </h4>
      {open && (
        <div id={`${id}-body`} role="region" aria-labelledby={`${id}-head`} className="grid gap-4 border-t border-line p-4 motion-safe:animate-fade-in">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField id={`${id}-name`} label="Nome ou apelido" value={e.name} autoComplete="off" onChange={(name) => onChange({ name })} />
            <SelectField id={`${id}-role`} label="Função" value={e.roleId} onChange={(roleId) => onChange({ roleId })} options={roles.map((r) => ({ value: r.id, label: r.name }))} />
            <NumberField
              label="Jornada contratada"
              value={e.weeklyHours}
              min={1}
              max={MAX_CONTRACT_HOURS}
              suffix="h/semana"
              hint={`Limite atual: ${maxHours} h. Nesta escala cada pessoa faz até ${limits.weeklyMinutes / 60} h.`}
              error={e.weeklyHours > maxHours ? `Acima do limite legal de ${maxHours} h: a escala usa ${maxHours} h, sem reduzir o salário.` : null}
              onChange={(weeklyHours) => onChange({ weeklyHours })}
            />
            <NumberField
              label="Salário mensal (opcional)"
              value={e.salary}
              prefix="R$"
              blank
              placeholder="Salário mínimo"
              hint={`Para o custo da hora extra e a comparação com contratar. Em branco, usamos o salário mínimo (${formatMoney(limits.minimumWage)}). Fica neste navegador.`}
              onChange={(salary) => onChange({ salary })}
            />
            <SelectField id={`${id}-pref`} label="Turno" value={e.shiftPreference} onChange={(shiftPreference) => onChange({ shiftPreference })} options={t.shiftPreferences()} />
            {alternating ? (
              <div className="grid content-start gap-1.5">
                <p className="label m-0">Folga fixa</p>
                <p className="hint">Na 12x36 os dias de trabalho e de folga se alternam: não há folga fixa num dia da semana.</p>
              </div>
            ) : (
              <SelectField
                id={`${id}-rest`}
                label="Folga fixa"
                value={e.fixedRestDay}
                onChange={(v) => onChange({ fixedRestDay: Number(v) })}
                options={[{ value: -1, label: 'Sem folga fixa (a escala decide)' }, ...[0, 1, 2, 3, 4, 5, 6].map((d) => ({ value: d, label: t.dayLong(d) }))]}
              />
            )}
            <SelectField
              id={`${id}-sex`}
              label="Sexo"
              value={e.sex ?? ''}
              hint="Mulheres têm um domingo de folga a cada 15 dias (CLT, art. 386)."
              onChange={(sex) => onChange({ sex })}
              options={SEX_OPTIONS}
            />
            <div className="grid content-start gap-3">
              <CheckField id={`${id}-minor`} label="Menor de 18 anos" hint="Sem trabalho noturno nem hora extra." checked={Boolean(e.minor)} onChange={(minor) => onChange({ minor })} />
              <CheckField id={`${id}-absent`} label="Ausente (férias ou afastamento)" hint="Fica fora da escala até você desmarcar." checked={Boolean(e.absent)} onChange={(absent) => onChange({ absent })} />
            </div>
          </div>
          <fieldset className="min-w-0">
            <legend className="label">Dias em que não pode trabalhar</legend>
            <p className="hint mb-2">Ex.: estuda à noite às quartas, outro emprego aos sábados. A escala nunca coloca a pessoa para trabalhar nesses dias.</p>
            <div className="flex flex-wrap gap-2">
              {e.unavailableDays.map((off, d) => (
                <label
                  key={d}
                  className={`flex min-h-10 cursor-pointer items-center gap-2 rounded-full border-2 px-3.5 text-sm font-semibold transition-colors has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus ${off ? 'border-danger bg-danger-soft text-danger' : 'border-line hover:border-brand'}`}
                >
                  <input type="checkbox" className="size-4 accent-current" checked={off} onChange={(ev) => onChange({ unavailableDays: e.unavailableDays.map((v, k) => (k === d ? ev.target.checked : v)) })} />
                  <span aria-hidden="true">{t.dayShort(d)}</span>
                  <span className="sr-only">{t.dayLong(d)}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <button type="button" className="btn btn-danger btn-sm w-fit" onClick={onRemove}>
            <Icon icon={faTrashCan} />
            Remover {e.name || 'funcionário'}
          </button>
        </div>
      )}
    </li>
  );
}

function CheckField({ id, label, hint, checked, onChange }) {
  return (
    <div className="grid gap-0.5">
      <label htmlFor={id} className="flex cursor-pointer items-center gap-2.5 font-semibold">
        <input id={id} type="checkbox" className="size-5 accent-brand" checked={checked} aria-describedby={`${id}-hint`} onChange={(ev) => onChange(ev.target.checked)} />
        {label}
      </label>
      <p id={`${id}-hint`} className="hint pl-7.5">{hint}</p>
    </div>
  );
}
