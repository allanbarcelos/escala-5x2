import { Callout, DataTable, Icon, NumberField } from '../../../components/ui/index.js';
import { faScaleBalanced } from '../../../components/ui/icons.js';
import { formatMoney, formatNumber } from '../../../lib/format.js';
import { MAX_ADMISSION_COST, MAX_BENEFITS, MAX_CHARGES_RATE, MAX_INDIRECT_RATE } from '../../../services/FormStateService.js';

const hours = (minutes) => `${formatNumber(Math.round(minutes / 6) / 10)} h`;
const people = (n) => `${n} ${n === 1 ? 'pessoa' : 'pessoas'}`;
const percent = (rate) => `${formatNumber(Math.round(rate * 1000) / 10)}%`;

// Per role: hires that cannot be avoided to keep the opening hours, and whether paying
// overtime or hiring more people costs the business less each month, with the cost settings
// (employer charges, benefits, admission, indirect cost of overtime) the comparison uses.
export default function StaffingAdvice({ result, data, set }) {
  const { staffing, limits, indirectRate, costs, summary } = result;
  const decisions = staffing.filter((s) => s.decision !== 'none');
  const spare = staffing.filter((s) => s.decision === 'none' && s.spare > 0);
  const tight = staffing.filter((s) => s.decision === 'none' && s.spare === 0 && s.current > 0);
  if (!decisions.length && !spare.length && !tight.length) return null;
  const required = staffing.reduce((s, r) => s + r.requiredHires, 0);
  const usesMinimumWage = summary.minimumWageCount > 0 || decisions.some((s) => s.hireSalarySource === 'minimumWage');

  return (
    <section aria-labelledby="decision-title" className="card grid gap-4">
      <h3 id="decision-title" className="m-0 flex items-center gap-2 text-xl">
        <Icon icon={faScaleBalanced} className="text-brand" />
        Hora extra ou contratar?
      </h3>

      {required > 0 && (
        <Callout tone="warning" title={`Contratação inevitável: ${people(required)}`}>
          <p>Mesmo com o máximo de hora extra permitido ({hours(limits.overtimeCap)} por dia, até {hours(limits.dailyTotalCap)} de trabalho no dia), a equipe atual não cobre todo o horário de atendimento. Para manter o horário, é preciso contratar ao menos {people(required)} ou reduzir o horário.</p>
        </Callout>
      )}

      {decisions.map((s) => <RoleDecision key={s.roleId} advice={s} costs={costs} />)}

      {spare.map((s) => (
        <p key={s.roleId} className="m-0">
          <strong>{s.name}:</strong> a escala fecha com {people(s.minimumTeam)}; você tem {s.current}. Se até {people(s.spare)} faltar{s.spare > 1 ? 'em' : ''} (férias, doença), o horário continua coberto.
        </p>
      ))}
      {tight.map((s) => (
        <p key={s.roleId} className="m-0">
          <strong>{s.name}:</strong> a equipe de {s.current} é a menor que cobre o horário. Se alguém faltar, sobra hora extra ou horário descoberto; marque a pessoa como ausente no cadastro para simular.
        </p>
      ))}

      {decisions.length > 0 && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <NumberField
              label="Encargos sobre a folha"
              value={Math.round(costs.chargesRate * 100)}
              min={0}
              max={MAX_CHARGES_RATE * 100}
              integer
              suffix="%"
              hint="INSS, FGTS, 13º, férias. Simples Nacional: 35% a 40%."
              onChange={(value) => set({ chargesRate: value / 100 })}
            />
            <NumberField
              label="Benefícios por contratação"
              value={costs.benefitsPerHire}
              min={0}
              max={MAX_BENEFITS}
              prefix="R$"
              hint="Por mês: vale-transporte, refeição, plano de saúde."
              onChange={(value) => set({ benefitsPerHire: value })}
            />
            <NumberField
              label="Custo de admissão"
              value={costs.admissionCost}
              min={0}
              max={MAX_ADMISSION_COST}
              prefix="R$"
              hint="Uma vez: recrutamento, exames, treinamento. Dividido em 12 meses."
              onChange={(value) => set({ admissionCost: value })}
            />
            <NumberField
              label="Custo indireto da hora extra"
              value={Math.round(indirectRate * 100)}
              min={0}
              max={MAX_INDIRECT_RATE * 100}
              integer
              suffix="%"
              hint="Cansaço, faltas, erros e acidentes de quem faz hora extra todo mês."
              onChange={(value) => set({ overtimeIndirectRate: value / 100 })}
            />
          </div>
          {(data.chargesRate != null || data.benefitsPerHire != null || data.admissionCost != null || data.overtimeIndirectRate != null) && (
            <button
              type="button"
              className="btn btn-ghost btn-sm w-fit"
              onClick={() => set({ chargesRate: null, benefitsPerHire: null, admissionCost: null, overtimeIndirectRate: null })}
            >
              Voltar aos valores padrão
            </button>
          )}
          <details className="hint">
            <summary className="cursor-pointer font-semibold">Como comparamos</summary>
            <ul className="m-0 mt-2 grid gap-1 pl-5">
              <li>Contratar: salário × (1 + encargos de {percent(costs.chargesRate)}) + benefícios + admissão ÷ 12, por pessoa e por mês.</li>
              <li>Hora extra: horas × salário ÷ divisor do contrato (horas semanais × 5, no máximo {limits.divisor}) × {formatNumber(1 + limits.overtimePremium)}, mais o reflexo no repouso remunerado ({percent(summary.dsrRate)}: domingos e feriados ÷ demais dias dos próximos 12 meses, Súmula 172 do TST).</li>
              <li>Também entram, para cada opção, o adicional noturno, os feriados trabalhados em dobro e, na 12x36, o intervalo indenizado; todos com os encargos.</li>
              <li>Custo indireto: {percent(indirectRate)} do valor da hora extra.</li>
              <li>Médias por mês de {formatNumber(Math.round((365.25 / 12 / 7) * 1000) / 1000)} semanas. Os salários de quem já trabalha não mudam entre as opções e ficam fora da conta.</li>
            </ul>
          </details>
          {usesMinimumWage && (
            <p className="hint m-0">
              Sem salário informado, usamos o salário mínimo de {formatMoney(limits.minimumWage)} ({limits.minimumWageYear}{limits.minimumWageProvisional ? ', valor anunciado, ainda sem decreto' : ''}) para quem já trabalha e para as novas contratações; informe os salários para um cálculo mais preciso.
            </p>
          )}
        </>
      )}
    </section>
  );
}

function RoleDecision({ advice: s, costs }) {
  if (s.decision === 'unreachable') {
    return (
      <div className="grid gap-2">
        <h4 className="m-0 text-base">{s.name}</h4>
        <p className="m-0">Contratar mais gente não fecha o horário desta função: algum dia ou faixa não pode ser coberto dentro das regras (indisponibilidades, folgas fixas, descanso entre jornadas). Revise o horário de funcionamento, as faixas ou as restrições da equipe.</p>
      </div>
    );
  }
  const { best, options } = s;
  const first = options[0];
  const last = options.at(-1);
  const savings = Math.max(first.total, last.total) - best.total;
  const salaryNote = s.hireSalarySource === 'role' ? 'média salarial da função, em tempo integral' : 'salário mínimo';
  const verdict = {
    overtime: s.requiredHires > 0
      ? `Contrate ${people(s.requiredHires)} (obrigatório) e cubra o resto com hora extra.`
      : 'Vale mais pagar hora extra.',
    hire: s.requiredHires === s.hires
      ? `Contrate ${people(s.hires)}: é o mínimo para cobrir o horário e já zera a hora extra evitável.`
      : `Vale mais contratar ${people(s.hires)} e zerar a hora extra evitável.`,
    mixed: `Vale mais contratar ${people(best.hires)} e manter um pouco de hora extra.`,
  }[s.decision];

  const label = (o) => {
    if (o.hires === s.hires && o.avoidableMinutes < 1) return o.hires ? `Contratar ${o.hires} e zerar a hora extra` : 'Sem hora extra';
    if (o.hires === 0) return 'Manter a equipe e pagar hora extra';
    return o.hires === s.requiredHires ? `Contratar ${o.hires} (mínimo) e pagar hora extra` : `Contratar ${o.hires} e pagar hora extra`;
  };
  const shown = options.length <= 4 ? options : [...new Set([first, best, last])].sort((a, b) => a.hires - b.hires);
  const rows = shown.map((o) => ({
    id: o.hires,
    option: (
      <span className="flex flex-wrap items-center gap-2">
        {label(o)}
        {o === best && <span className="badge bg-ok-soft text-ok">mais barato</span>}
      </span>
    ),
    hiring: o.hires > 0 ? formatMoney(o.hires * s.perHire) : '—',
    pay: o.payCost >= 0.5 ? `${o.overtimeMinutes >= 1 ? `${hours(o.overtimeMinutes)} · ` : ''}${formatMoney(o.payCost * (1 + costs.chargesRate))}` : '—',
    indirect: o.indirectCost > 0 ? formatMoney(o.indirectCost) : '—',
    total: <strong>{formatMoney(o.total)}</strong>,
  }));

  return (
    <div className="grid gap-2">
      <h4 className="m-0 text-base">{s.name} <span className="font-normal text-muted">({s.current} hoje)</span></h4>
      <p className="m-0">
        <strong>{verdict}</strong>
        {savings >= 1 && ` Economia de ${formatMoney(savings)}/mês frente à opção mais cara.`}
        {s.hires > 0 && ` Cada nova pessoa custa ${formatMoney(s.perHire)}/mês para a empresa (salário de ${formatMoney(s.hireSalary)}, ${salaryNote}, com encargos e benefícios).`}
        {s.structuralMinutes >= 1 && ` ${hours(s.structuralMinutes)}/mês de hora extra vêm da hora noturna reduzida e ficam em qualquer opção.`}
      </p>
      <DataTable
        caption={`Custo mensal de cada opção para ${s.name}`}
        captionHidden
        columns={[
          { key: 'option', label: 'Opção', rowHeader: true },
          { key: 'hiring', label: 'Novas contratações', numeric: true },
          { key: 'pay', label: 'Hora extra e adicionais', numeric: true },
          { key: 'indirect', label: 'Custo indireto', numeric: true },
          { key: 'total', label: 'Total/mês', numeric: true },
        ]}
        rows={rows}
      />
    </div>
  );
}
