import { DataTable } from '../../../components/ui/index.js';
import { formatMoney, formatNumber } from '../../../lib/format.js';

const hours = (minutes) => formatNumber(Math.round(minutes / 6) / 10);

export default function PeopleTable({ result }) {
  const roleName = new Map(result.roles.map((r) => [r.role.id, r.role.name]));
  const rows = result.summary.people.map((p) => ({
    id: p.employeeId,
    name: p.name || 'Sem nome',
    role: roleName.get(p.roleId),
    days: formatNumber(Math.round(p.shiftsPerWeek * 10) / 10),
    weekly: `${hours(p.weeklyMinutes)} h`,
    overtime: p.monthlyOvertimeMinutes > 0 ? `${hours(p.monthlyOvertimeMinutes)} h` : '—',
    night: p.monthlyNightMinutes > 0 ? `${hours(p.monthlyNightMinutes)} h` : '—',
    cost: p.monthlyExtraCost >= 0.5 ? formatMoney(p.monthlyExtraCost) : '—',
  }));
  const away = result.schedule.employees.filter((e) => e.absent).map((e) => e.employee.name || 'Sem nome');
  return (
    <section aria-labelledby="people-title" className="grid gap-3">
      <h3 id="people-title" className="m-0 text-xl">Por funcionário</h3>
      <DataTable
        caption="Jornada média e horas a pagar por funcionário"
        captionHidden
        columns={[
          { key: 'name', label: 'Funcionário', rowHeader: true },
          { key: 'role', label: 'Função' },
          { key: 'days', label: 'Dias/semana', numeric: true },
          { key: 'weekly', label: 'Horas/semana', numeric: true },
          { key: 'overtime', label: 'Hora extra/mês', numeric: true },
          { key: 'night', label: 'Noturnas/mês', numeric: true },
          { key: 'cost', label: 'Adicionais/mês', numeric: true },
        ]}
        rows={rows}
      />
      <p className="hint m-0">Adicionais: hora extra com o reflexo no repouso remunerado, adicional noturno, feriados em dobro e, na 12x36, o intervalo indenizado. Sem encargos.</p>
      {away.length > 0 && <p className="hint m-0">Ausentes (férias ou afastamento), fora da escala: {away.join(', ')}.</p>}
      {result.limits.regime.kind === 'alternating' && result.summary.people.some((p) => p.monthlyExcessMinutes > 0) && (
        <p className="hint">Na 12x36, a hora extra mostrada inclui o que passa do limite semanal na média do mês: {result.limits.collectiveAgreement ? 'compensado pelo acordo coletivo informado' : 'sem acordo coletivo, é paga'}.</p>
      )}
    </section>
  );
}
