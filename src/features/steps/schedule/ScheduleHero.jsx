import { Icon } from '../../../components/ui/index.js';
import { faCircleCheck, faClock, faMoon, faTriangleExclamation, faUserPlus } from '../../../components/ui/icons.js';
import { formatMoney, formatNumber, formatPercent } from '../../../lib/format.js';
import { formatDuration } from '../../../lib/time.js';

const hours = (minutes) => `${formatNumber(Math.round(minutes / 6) / 10)} h`;

export default function ScheduleHero({ result }) {
  const { summary, staffing, limits } = result;
  const hires = staffing.reduce((s, r) => s + r.hires, 0);
  const required = staffing.reduce((s, r) => s + r.requiredHires, 0);
  const clean = summary.monthlyOvertimeMinutes < 1 && summary.monthlyUncoveredMinutes < 1;
  const facts = [
    { icon: faClock, label: 'Horário coberto', value: formatPercent(summary.coverage) },
    { icon: faTriangleExclamation, label: 'Sem cobertura mínima', value: `${hours(summary.monthlyUncoveredMinutes)}/mês` },
    { icon: faMoon, label: 'Horas noturnas', value: `${hours(summary.monthlyNightMinutes)}/mês` },
    { icon: faUserPlus, label: required > 0 ? 'Contratações inevitáveis / para zerar a hora extra' : 'Contratações para zerar a hora extra', value: required > 0 ? `${required} / ${hires}` : hires },
  ];
  // What is paid on top of the salaries, before employer charges.
  const parts = [
    ['hora extra', summary.monthlyOvertimeCost],
    ['reflexo no DSR', summary.monthlyDsrCost],
    [`adicional noturno de ${formatNumber((limits.night.premium ?? 0) * 100)}%`, summary.monthlyNightPremiumCost],
    ['feriados em dobro', summary.monthlyHolidayCost],
    ['intervalo indenizado da 12x36', summary.monthlyBreakIndemnityCost],
  ].filter(([, v]) => v >= 0.5);
  return (
    <section aria-labelledby="hero-title" className="grid gap-5 rounded-2xl bg-gradient-to-br from-brand-strong to-brand p-5 text-on-brand shadow-md sm:p-7 motion-safe:animate-slide-up">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h3 id="hero-title" className="m-0 text-base font-semibold opacity-90">Hora extra prevista por mês</h3>
          <p className="m-0 text-5xl font-extrabold tracking-tight sm:text-6xl" aria-live="polite">{hours(summary.monthlyOvertimeMinutes)}</p>
        </div>
        {summary.monthlyExtraCost > 0 && (
          <p className="m-0 rounded-xl bg-white/15 px-4 py-2">
            <span className="block text-sm opacity-90">Além dos salários (sem encargos)</span>
            <strong className="text-xl">{formatMoney(summary.monthlyExtraCost)}/mês</strong>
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
      <div className="grid gap-1 text-sm opacity-95">
        <p className="m-0 flex items-start gap-2">
          {clean && <Icon icon={faCircleCheck} className="mt-0.5" />}
          <span>
            {clean
              ? 'A equipe cobre todo o horário sem hora extra.'
              : `Médias mensais do ciclo. A hora extra é paga com adicional de ${formatNumber(limits.overtimePremium * 100)}%, sobre o salário dividido pelo divisor do contrato (horas semanais × 5, no máximo ${limits.divisor}).`}
            {summary.minimumWageCount > 0 && ` Para ${summary.minimumWageCount === 1 ? '1 pessoa' : `${summary.minimumWageCount} pessoas`} sem salário informado, usamos o salário mínimo de ${formatMoney(limits.minimumWage)} (${limits.minimumWageYear}${limits.minimumWageProvisional ? ', valor anunciado, ainda sem decreto' : ''}).`}
          </span>
        </p>
        {parts.length > 1 && <p className="m-0">Composição: {parts.map(([label, value]) => `${label} ${formatMoney(value)}`).join(' · ')}.</p>}
        {summary.monthlyStructuralOvertimeMinutes >= 1 && (
          <p className="m-0">
            {hours(summary.monthlyStructuralOvertimeMinutes)} da hora extra não somem contratando: vêm da hora noturna reduzida (cada 52min30s à noite vale 1 h){limits.regime.kind === 'alternating' ? ' ou da média da 12x36 acima do limite semanal' : ''}. Turnos noturnos mais curtos{limits.regime.kind === 'alternating' ? ', um folguista ou um acordo de compensação' : ''} evitam essa hora extra.
          </p>
        )}
        {summary.monthlyCompensatedMinutes >= 1 && <p className="m-0">{hours(summary.monthlyCompensatedMinutes)} por mês acima do limite semanal ficam compensadas pelo acordo coletivo informado.</p>}
        {summary.monthlyBreakGapMinutes >= 1 && <p className="m-0">Durante os intervalos de refeição faltam {hours(summary.monthlyBreakGapMinutes)}/mês de cobertura mínima, mesmo escalonando: considere quem cobre o almoço.</p>}
        {limits.dailyProvisional && limits.regime.kind !== 'alternating' && limits.dailyMinutes > 480 && (
          <p className="m-0">Jornada de até {formatDuration(limits.dailyMinutes)} por dia: vale pela cautelar do STF nas ADIs 8041/8042, ainda sem referendo do plenário; a EC 141 fala em 8 h diárias, ampliáveis por acordo ou convenção coletiva.</p>
        )}
      </div>
    </section>
  );
}
