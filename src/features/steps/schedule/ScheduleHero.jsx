import { Icon } from '../../../components/ui/index.js';
import { faCircleCheck, faClock, faMoon, faTriangleExclamation, faUserPlus } from '../../../components/ui/icons.js';
import { formatMoney, formatNumber, formatPercent } from '../../../lib/format.js';

const hours = (minutes) => `${formatNumber(Math.round(minutes / 6) / 10)} h`;

export default function ScheduleHero({ result }) {
  const { summary, staffing } = result;
  const hires = staffing.reduce((s, r) => s + r.hires, 0);
  const required = staffing.reduce((s, r) => s + r.requiredHires, 0);
  const clean = summary.monthlyOvertimeMinutes < 1 && summary.monthlyUncoveredMinutes < 1;
  const facts = [
    { icon: faClock, label: 'Horário coberto', value: formatPercent(summary.coverage) },
    { icon: faTriangleExclamation, label: 'Sem cobertura mínima', value: `${hours(summary.monthlyUncoveredMinutes)}/mês` },
    { icon: faMoon, label: 'Horas noturnas', value: `${hours(summary.monthlyNightMinutes)}/mês` },
    { icon: faUserPlus, label: required > 0 ? 'Contratações inevitáveis / para zerar a hora extra' : 'Contratações para zerar a hora extra', value: required > 0 ? `${required} / ${hires}` : hires },
  ];
  return (
    <section aria-labelledby="hero-title" className="grid gap-5 rounded-2xl bg-gradient-to-br from-brand-strong to-brand p-5 text-on-brand shadow-md sm:p-7 motion-safe:animate-slide-up">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h3 id="hero-title" className="m-0 text-base font-semibold opacity-90">Hora extra prevista por mês</h3>
          <p className="m-0 text-5xl font-extrabold tracking-tight sm:text-6xl" aria-live="polite">{hours(summary.monthlyOvertimeMinutes)}</p>
        </div>
        {summary.monthlyOvertimeCost > 0 && (
          <p className="m-0 rounded-xl bg-white/15 px-4 py-2">
            <span className="block text-sm opacity-90">Custo estimado</span>
            <strong className="text-xl">{formatMoney(summary.monthlyOvertimeCost)}/mês</strong>
          </p>
        )}
      </div>
      <dl className="m-0 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {facts.map((f) => (
          <div key={f.label} className="rounded-xl bg-white/10 p-3">
            <dt className="flex items-center gap-2 text-sm opacity-90"><Icon icon={f.icon} />{f.label}</dt>
            <dd className="m-0 mt-1 text-xl font-bold">{f.value}</dd>
          </div>
        ))}
      </dl>
      <p className="m-0 flex items-start gap-2 text-sm opacity-95">
        {clean && <Icon icon={faCircleCheck} className="mt-0.5" />}
        <span>
          {clean
            ? 'A equipe cobre todo o horário sem hora extra.'
            : `Médias mensais do ciclo. A hora extra é paga com adicional de ${formatNumber(result.limits.overtimePremium * 100)}%; o custo usa o salário informado e o divisor legal.`}
          {summary.minimumWageCount > 0 && ` Para ${summary.minimumWageCount === 1 ? '1 pessoa' : `${summary.minimumWageCount} pessoas`} sem salário informado, usamos o salário mínimo de ${formatMoney(result.limits.minimumWage)} (${result.limits.minimumWageYear}).`}
        </span>
      </p>
    </section>
  );
}
