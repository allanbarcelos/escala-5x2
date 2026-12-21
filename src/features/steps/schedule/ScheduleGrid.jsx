import { Fragment, useEffect, useState } from 'react';
import { Icon, SelectField, Tabs } from '../../../components/ui/index.js';
import { faMoon, faTriangleExclamation } from '../../../components/ui/icons.js';
import { useFormText } from '../../../hooks/useFormText.js';
import { formatClock, formatDuration } from '../../../lib/time.js';
import { addDays } from '../../../services/ScheduleCalculator.js';

const CELL = 'border border-line px-1.5 py-1.5 text-center align-middle text-[0.8rem] leading-tight';

function Cell({ cell, onToggle }) {
  if (!cell || cell.type === 'closed') return <td className={`${CELL} hatched text-muted`}>Fechado</td>;
  if (cell.type === 'absent') return <td className={`${CELL} bg-surface-2 italic text-muted`}>Ausente</td>;
  const manual = cell.manual ? ' outline-2 outline-dashed outline-brand -outline-offset-2' : '';
  const content = cell.type === 'rest'
    ? <span className="font-semibold text-muted">Folga</span>
    : (
      <>
        <span className="tabular block whitespace-nowrap font-semibold">{formatClock(cell.start)}–{formatClock(cell.end)}</span>
        {cell.overtime > 0 && <span className="mt-0.5 block text-[0.72rem] font-bold text-warn">+{formatDuration(cell.overtime)} hora extra</span>}
        {cell.breakMinutes > 0 && cell.breakStart != null && (
          <span className="mt-0.5 block text-[0.72rem] text-muted">intervalo {formatClock(cell.breakStart)}–{formatClock(cell.breakStart + cell.breakMinutes)}</span>
        )}
        {cell.night > 0 && (
          <span className="mt-0.5 flex items-center justify-center gap-1 text-[0.72rem] text-muted">
            <Icon icon={faMoon} /> {formatDuration(cell.night)} noturno
          </span>
        )}
      </>
    );
  const tone = cell.type === 'rest' ? 'bg-surface-2' : cell.overtime > 0 ? 'bg-warn-soft' : 'bg-brand-soft';
  if (!onToggle) return <td className={`${CELL} ${tone}${manual}`}>{content}{cell.manual && <span className="sr-only"> (ajuste manual)</span>}</td>;
  return (
    <td className={`${CELL} ${tone}${manual} p-0`}>
      <button
        type="button"
        className="size-full min-h-12 cursor-pointer px-1.5 py-1.5 hover:bg-brand/10 focus-visible:outline-2 focus-visible:outline-brand"
        onClick={onToggle}
        aria-label={cell.manual ? 'Desfazer o ajuste deste dia' : cell.type === 'rest' ? 'Trocar a folga por trabalho' : 'Trocar o trabalho por folga'}
      >
        {content}
      </button>
    </td>
  );
}

function CoverageCell({ c }) {
  if (!c?.open) return <td className={`${CELL} hatched`}><span className="sr-only">Fechado</span></td>;
  const short = c.uncoveredMinutes > 0;
  return (
    <td className={`${CELL} tabular font-semibold ${short ? 'bg-danger-soft text-danger' : 'text-muted'}`}>
      {c.present}/{c.required}
      {short && (
        <span className="mt-0.5 flex items-center justify-center gap-1 text-[0.72rem] font-bold">
          <Icon icon={faTriangleExclamation} /> falta {formatDuration(c.uncoveredMinutes)}
        </span>
      )}
    </td>
  );
}

function WeekTable({ result, week, roleId, onToggle }) {
  const t = useFormText();
  const { schedule, startDate } = result;
  const roles = schedule.roles.filter(({ role }) => roleId === 'all' || role.id === roleId);
  return (
    <div className="print-break overflow-x-auto rounded-xl border border-line" tabIndex={0} role="region" aria-label={`Escala da semana ${week + 1}`}>
      <table className="w-full min-w-[760px] border-collapse">
        <caption className="p-3 text-left font-bold">
          Semana {week + 1}{schedule.weeks > 1 ? ` (a partir de ${formatShort(addDays(startDate, week * 7))})` : ''}
        </caption>
        <thead className="sticky top-0 bg-surface">
          <tr>
            <th scope="col" className="w-44 px-2 py-2 text-left text-xs font-semibold uppercase tracking-wide text-muted">Funcionário</th>
            {[0, 1, 2, 3, 4, 5, 6].map((d) => (
              <th key={d} scope="col" className="px-1 py-2 text-center text-xs font-semibold text-muted">
                <abbr title={t.dayLong(d)} className="no-underline">{t.dayShort(d)}</abbr>
                <span className="block font-normal">{formatShort(addDays(startDate, week * 7 + d))}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {roles.map(({ role, coverage }) => (
            <Fragment key={role.id}>
              <tr>
                <th scope="colgroup" colSpan={8} className="bg-surface-2 px-2 py-1.5 text-left text-xs font-bold uppercase tracking-wide text-brand">{role.name}</th>
              </tr>
              {schedule.employees.filter((e) => e.employee.roleId === role.id).map(({ employee, weeks }) => (
                <tr key={employee.id}>
                  <th scope="row" className="border border-line px-2 py-1.5 text-left text-sm font-semibold">{employee.name || 'Sem nome'}</th>
                  {weeks[week].map((cell, d) => (
                    <Cell key={d} cell={cell} onToggle={onToggle && cell && ['work', 'rest'].includes(cell.type) ? () => onToggle(employee.id, week, d) : null} />
                  ))}
                </tr>
              ))}
              <tr>
                <th scope="row" className="border border-line px-2 py-1.5 text-left text-xs font-semibold text-muted">Presentes / necessários</th>
                {coverage[week].map((c, d) => <CoverageCell key={d} c={c} />)}
              </tr>
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function ScheduleGrid({ result, data, set }) {
  const { schedule } = result;
  const [week, setWeek] = useState('0');
  const [roleId, setRoleId] = useState('all');
  const [printing, setPrinting] = useState(false);
  const [editing, setEditing] = useState(false);
  const edits = Object.values(data?.overrides ?? {}).reduce((sum, days) => sum + Object.keys(days).length, 0);

  // A click turns a work day into a rest day or back; clicking an edited day undoes the edit.
  const toggle = (employeeId, w, d) => set((current) => {
    const overrides = { ...(current.overrides ?? {}) };
    const mine = { ...(overrides[employeeId] ?? {}) };
    const key = `${w}-${d}`;
    const cell = schedule.employees.find((e) => e.employee.id === employeeId)?.weeks[w]?.[d];
    if (mine[key]) delete mine[key];
    else mine[key] = cell?.type === 'work' ? 'rest' : 'work';
    if (Object.keys(mine).length) overrides[employeeId] = mine;
    else delete overrides[employeeId];
    return { overrides };
  });

  // Printing always shows every week of the cycle.
  useEffect(() => {
    const before = () => setPrinting(true);
    const after = () => setPrinting(false);
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => {
      window.removeEventListener('beforeprint', before);
      window.removeEventListener('afterprint', after);
    };
  }, []);

  const weeks = Array.from({ length: schedule.weeks }, (_, w) => w);
  const role = schedule.roles.some((r) => r.role.id === roleId) ? roleId : 'all';
  const current = week === 'all' || Number(week) < schedule.weeks ? week : '0';
  const tables = (which) => (which === 'all' ? weeks : [Number(which)]).map((w) => (
    <WeekTable key={w} result={result} week={w} roleId={role} onToggle={editing && !printing ? toggle : null} />
  ));

  if (printing) return <div className="grid gap-4">{tables('all')}</div>;

  return (
    <div className="grid gap-3">
      {set && (
        <div className="flex flex-wrap items-center gap-2 no-print">
          <button type="button" className={`btn btn-sm ${editing ? 'btn-primary' : 'btn-ghost'}`} aria-pressed={editing} onClick={() => setEditing(!editing)}>
            {editing ? 'Concluir ajustes' : 'Ajustar a escala à mão'}
          </button>
          {edits > 0 && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => set({ overrides: {} })}>
              Desfazer {edits === 1 ? 'o ajuste manual' : `os ${edits} ajustes manuais`}
            </button>
          )}
          {editing && <p className="hint m-0">Clique num dia para trocar trabalho por folga ou folga por trabalho (no turno de costume). A conferência legal e a cobertura são refeitas na hora.</p>}
        </div>
      )}
      {schedule.roles.length > 1 && (
        <div className="max-w-xs no-print">
          <SelectField
            label="Mostrar função"
            value={role}
            onChange={setRoleId}
            options={[{ value: 'all', label: 'Todas as funções' }, ...schedule.roles.map(({ role: r }) => ({ value: r.id, label: r.name }))]}
          />
        </div>
      )}
      {schedule.weeks > 1 ? (
        <Tabs
          label="Semanas do ciclo"
          tabs={[...weeks.map((w) => ({ id: String(w), label: `Semana ${w + 1}` })), { id: 'all', label: 'Todas' }]}
          active={current}
          onChange={setWeek}
        >
          {(id) => <div className="grid gap-4">{tables(id)}</div>}
        </Tabs>
      ) : (
        tables('0')
      )}
      <Legend night={result.limits.night} />
    </div>
  );
}

function Legend({ night }) {
  const item = 'flex items-center gap-2';
  const swatch = 'inline-block size-4 rounded border border-line';
  return (
    <ul className="m-0 flex list-none flex-wrap gap-x-5 gap-y-2 p-0 text-sm text-muted" aria-label="Legenda">
      <li className={item}><span className={`${swatch} bg-brand-soft`} aria-hidden="true" /> Trabalho (horário com intervalo)</li>
      <li className={item}><span className={`${swatch} bg-warn-soft`} aria-hidden="true" /> Com hora extra</li>
      <li className={item}><span className={`${swatch} bg-surface-2`} aria-hidden="true" /> Folga</li>
      <li className={item}><span className={`${swatch} hatched`} aria-hidden="true" /> Fechado</li>
      <li className={item}><span className={`${swatch} outline-2 outline-dashed outline-brand`} aria-hidden="true" /> Ajuste manual</li>
      <li className={item}><Icon icon={faMoon} /> Horas no período noturno ({formatClock(night.startMinute)} às {formatClock(night.endMinute)})</li>
    </ul>
  );
}

function formatShort(iso) {
  const [, m, d] = iso.split('-');
  return `${d}/${m}`;
}
