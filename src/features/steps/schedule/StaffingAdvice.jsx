import { Callout } from '../../../components/ui/index.js';
import { formatMoney } from '../../../lib/format.js';

export default function StaffingAdvice({ result }) {
  const roles = new Map(result.summary.roles.map((r) => [r.roleId, r]));
  const items = result.staffing.filter((s) => s.hires > 0 || s.spare > 0);
  if (!items.length) return null;
  return (
    <Callout tone="info" title="Como zerar a hora extra">
      <ul>
        {items.map((s) => {
          const role = roles.get(s.roleId);
          if (s.hires > 0) {
            return (
              <li key={s.roleId}>
                <strong>{s.name}:</strong> {s.reachable ? `contratar ${s.hires} ${s.hires === 1 ? 'pessoa' : 'pessoas'}` : 'a equipe precisa crescer muito'} (de {s.current} para {s.current + s.hires}) elimina a hora extra e cobre todo o horário.
                {role?.monthlyOvertimeCost > 0 && role.averageSalary > 0 && ` Hoje a hora extra dessa função custa ${formatMoney(role.monthlyOvertimeCost)}/mês; cada nova pessoa custa a partir de ${formatMoney(role.averageSalary)}/mês de salário, mais encargos.`}
              </li>
            );
          }
          return (
            <li key={s.roleId}>
              <strong>{s.name}:</strong> a escala fecha com {s.minimumTeam} {s.minimumTeam === 1 ? 'pessoa' : 'pessoas'}; você tem {s.current}. A folga de {s.spare} cobre faltas, férias e picos.
            </li>
          );
        })}
      </ul>
    </Callout>
  );
}
