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
    cost: p.monthlyOvertimeCost > 0 ? formatMoney(p.monthlyOvertimeCost) : '—',
  }));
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
          { key: 'cost', label: 'Custo HE/mês', numeric: true },
        ]}
        rows={rows}
      />
      {result.limits.regime.kind === 'alternating' && result.summary.people.some((p) => p.monthlyExcessMinutes > 0) && (
        <p className="hint">Na 12x36, a hora extra mostrada é o que passa do limite semanal na média do mês: pode ser compensada em folga ou paga.</p>
      )}
    </section>
  );
}
