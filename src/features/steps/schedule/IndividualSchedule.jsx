import { useEffect, useState } from 'react';
import { Icon, SelectField } from '../../../components/ui/index.js';
import { faArrowUpRightFromSquare, faCalendarDays, faCopy, faPrint } from '../../../components/ui/icons.js';
import { useFeedback } from '../../../hooks/useFeedback.js';
import { downloadFile } from '../../../lib/download.js';
import { buildCalendar } from '../../../lib/ical.js';
import { WEEKDAYS_LONG, describeCell, employeeMonth, employeeMonthText, monthLabel, monthOptions, shortDate } from '../../../lib/scheduleDates.js';
import { formatClock } from '../../../lib/time.js';
import { PRINT_CLASS } from '../../scenarios/print.js';

const slug = (text) => String(text || 'funcionario').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'funcionario';

async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Blocked (no permission, insecure page): try the old way below.
    }
  }
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  let copied = false;
  try {
    copied = document.execCommand('copy');
  } catch {
    copied = false;
  }
  area.remove();
  return copied;
}

// One person's schedule by date, to send, add to the phone's calendar or print.
export default function IndividualSchedule({ result, data }) {
  const { notify } = useFeedback();
  const { employees, roles } = result.schedule;
  const options = monthOptions(result.startDate);
  const [employeeId, setEmployeeId] = useState(employees[0]?.employee.id ?? '');
  const [value, setValue] = useState(options[0].value);

  useEffect(() => {
    const done = () => document.body.classList.remove(PRINT_CLASS);
    window.addEventListener('afterprint', done);
    return () => window.removeEventListener('afterprint', done);
  }, []);

  if (!employees.length) return <p className="hint">Cadastre funcionários para ver a escala de cada um.</p>;
  const row = employees.find((e) => e.employee.id === employeeId) ?? employees[0];
  const { employee } = row;
  const current = options.find((o) => o.value === value) ?? options[0];
  const rows = employeeMonth(result, data, employee.id, current.year, current.month);
  const roleName = roles.find((r) => r.role.id === employee.roleId)?.role.name ?? '';
  const name = employee.name || 'Sem nome';
  const text = employeeMonthText({ name, year: current.year, month: current.month, rows, formatClock });
  const shifts = rows.filter((r) => r.cell?.type === 'work');

  const copy = async () => {
    if (await copyText(text)) notify('Escala copiada. Cole na conversa.');
    else notify('Não foi possível copiar. Selecione o texto da tabela e copie.', { tone: 'warning' });
  };

  const downloadCalendar = () => {
    const events = shifts.map((r) => ({
      uid: `${employee.id}-${r.date}`,
      date: r.date,
      start: r.cell.start,
      end: r.cell.end,
      summary: roleName ? `Trabalho (${roleName})` : 'Trabalho',
      description: [r.holiday && `Feriado: ${r.holiday.name}`, r.cell.overtime > 0 && 'Inclui hora extra'].filter(Boolean).join('\n'),
    }));
    downloadFile(`escala-${slug(name)}-${current.value}.ics`, buildCalendar({ name: `Escala de ${name}`, events }), 'text/calendar');
    notify(`Agenda baixada com ${events.length} ${events.length === 1 ? 'turno' : 'turnos'}. Abra o arquivo no celular para adicionar.`);
  };

  const print = () => {
    document.body.classList.add(PRINT_CLASS);
    window.print();
    // Browsers that block until the dialog closes do not always fire afterprint.
    setTimeout(() => document.body.classList.remove(PRINT_CLASS), 1000);
  };

  return (
    <div className="grid gap-3">
      <div className="grid gap-3 sm:grid-cols-2 sm:max-w-xl no-print">
        <SelectField
          label="Funcionário"
          value={employee.id}
          onChange={setEmployeeId}
          options={employees.map(({ employee: e }) => ({ value: e.id, label: e.name || 'Sem nome' }))}
        />
        <SelectField label="Mês" value={current.value} onChange={setValue} options={options} />
      </div>
      <div className="flex flex-wrap gap-2 no-print">
        <button type="button" className="btn btn-ghost btn-sm" onClick={copy}>
          <Icon icon={faCopy} />
          Copiar texto
        </button>
        <a className="btn btn-ghost btn-sm no-underline" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">
          <Icon icon={faArrowUpRightFromSquare} />
          Compartilhar no WhatsApp<span className="sr-only"> (abre em nova aba)</span>
        </a>
        <button type="button" className="btn btn-ghost btn-sm" onClick={downloadCalendar} disabled={!shifts.length}>
          <Icon icon={faCalendarDays} />
          Baixar agenda (.ics)
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={print}>
          <Icon icon={faPrint} />
          Imprimir
        </button>
      </div>
      <div className="individual-print grid gap-2">
        <div className="overflow-x-auto rounded-xl border border-line" tabIndex={0} role="region" aria-label={`Escala de ${name}`}>
          <table className="w-full min-w-[420px] border-collapse text-sm">
            <caption className="p-3 text-left font-bold">
              Escala de {name}{roleName ? ` (${roleName})` : ''} – {monthLabel(current.year, current.month)}
            </caption>
            <thead>
              <tr className="text-left text-xs uppercase text-muted">
                <th scope="col" className="px-2 py-2">Data</th>
                <th scope="col" className="px-2 py-2">Dia</th>
                <th scope="col" className="px-2 py-2">Horário</th>
                <th scope="col" className="px-2 py-2">Feriado</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const work = r.cell?.type === 'work';
                return (
                  <tr key={r.date} className={r.holiday ? 'bg-warn-soft' : work ? '' : 'bg-surface-2'}>
                    <th scope="row" className="border-t border-line px-2 py-1.5 text-left font-semibold tabular">{shortDate(r.date)}</th>
                    <td className="border-t border-line px-2 py-1.5">{WEEKDAYS_LONG[r.weekday]}</td>
                    <td className={`border-t border-line px-2 py-1.5 tabular ${work ? 'font-semibold' : 'text-muted'}`}>{describeCell(r.cell, formatClock)}</td>
                    <td className="border-t border-line px-2 py-1.5">{r.holiday?.name ?? ''}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="hint">
          {shifts.length} {shifts.length === 1 ? 'dia de trabalho' : 'dias de trabalho'} no mês. Os horários incluem o intervalo de refeição.
        </p>
      </div>
    </div>
  );
}
