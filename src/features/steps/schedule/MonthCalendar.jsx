import { useState } from 'react';
import { SelectField } from '../../../components/ui/index.js';
import { formatClock } from '../../../lib/time.js';
import { WEEKDAYS_LONG, WEEKDAYS_SHORT, cellOn, holidaysIn, monthGrid, monthLabel, monthOptions } from '../../../lib/scheduleDates.js';

const DAY = 'border border-line p-1.5 align-top text-left text-[0.78rem] leading-snug';
const firstName = (name) => (name || 'Sem nome').trim().split(/\s+/)[0];

// The cycle laid on a real month: who works at what time, who is off, and the holidays.
export default function MonthCalendar({ result, data }) {
  const options = monthOptions(result.startDate);
  const [value, setValue] = useState(options[0].value);
  const [roleId, setRoleId] = useState('all');
  const current = options.find((o) => o.value === value) ?? options[0];
  const { roles, employees } = result.schedule;
  const role = roles.some((r) => r.role.id === roleId) ? roleId : 'all';
  const people = employees.filter((e) => role === 'all' || e.employee.roleId === role);

  const weeks = monthGrid(current.year, current.month);
  const holidays = holidaysIn(result, data, weeks[0][0].date, weeks.at(-1)[6].date);

  return (
    <div className="grid gap-3">
      <div className="grid gap-3 sm:grid-cols-2 sm:max-w-xl no-print">
        <SelectField label="Mês" value={current.value} onChange={setValue} options={options} />
        {roles.length > 1 && (
          <SelectField
            label="Função"
            value={role}
            onChange={setRoleId}
            options={[{ value: 'all', label: 'Todas as funções' }, ...roles.map(({ role: r }) => ({ value: r.id, label: r.name }))]}
          />
        )}
      </div>
      <div className="overflow-x-auto rounded-xl border border-line" tabIndex={0} role="region" aria-label={`Calendário de ${monthLabel(current.year, current.month)}`}>
        <table className="w-full min-w-[760px] table-fixed border-collapse">
          <caption className="p-3 text-left font-bold first-letter:uppercase">{monthLabel(current.year, current.month)}</caption>
          <thead>
            <tr>
              {WEEKDAYS_SHORT.map((d, i) => (
                <th key={d} scope="col" className="px-1 py-2 text-center text-xs font-semibold uppercase text-muted">
                  <abbr title={WEEKDAYS_LONG[i]} className="no-underline">{d}</abbr>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weeks.map((week) => (
              <tr key={week[0].date}>
                {week.map(({ date, inMonth }) => {
                  if (!inMonth) return <td key={date} className={`${DAY} bg-surface-2`}><span className="sr-only">Fora do mês</span></td>;
                  const holiday = holidays.get(date);
                  const rows = people.map((p) => ({ employee: p.employee, cell: cellOn(result, p.employee.id, date)?.cell }));
                  const working = rows.filter((r) => r.cell?.type === 'work').sort((a, b) => a.cell.start - b.cell.start);
                  const off = rows.filter((r) => r.cell?.type === 'rest');
                  const absent = rows.filter((r) => r.cell?.type === 'absent');
                  const closed = rows.length > 0 && rows.every((r) => !r.cell || r.cell.type === 'closed');
                  return (
                    <td key={date} className={`${DAY} ${holiday ? 'bg-warn-soft' : ''}`}>
                      <span className="block font-bold">{Number(date.slice(8))}<span className="sr-only">/{date.slice(5, 7)}</span></span>
                      {holiday && <span className="block font-semibold text-warn">{`Feriado: ${holiday.name}`}</span>}
                      {closed && <span className="block text-muted">Fechado</span>}
                      {working.length > 0 && (
                        <ul className="m-0 list-none p-0">
                          {working.map(({ employee, cell }) => (
                            <li key={employee.id} title={employee.name}>
                              {firstName(employee.name)} <span className="tabular whitespace-nowrap text-muted">{formatClock(cell.start)}–{formatClock(cell.end)}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                      {off.length > 0 && <span className="mt-0.5 block text-muted">Folga: {off.map((r) => firstName(r.employee.name)).join(', ')}</span>}
                      {absent.length > 0 && <span className="mt-0.5 block text-muted">Ausente: {absent.map((r) => firstName(r.employee.name)).join(', ')}</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="hint">
        O ciclo da escala se repete a partir de {result.startDate.split('-').reverse().join('/')}. Dias de feriado aparecem em destaque: confira se a empresa abre e combine a folga compensatória ou o pagamento em dobro de quem trabalhar.
      </p>
    </div>
  );
}
