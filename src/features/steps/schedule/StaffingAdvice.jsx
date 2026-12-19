import { Callout, DataTable, Icon, NumberField } from '../../../components/ui/index.js';
import { faScaleBalanced } from '../../../components/ui/icons.js';
import { formatMoney, formatNumber } from '../../../lib/format.js';
import { MAX_INDIRECT_RATE } from '../../../services/FormStateService.js';

const hours = (minutes) => `${formatNumber(Math.round(minutes / 6) / 10)} h`;
const people = (n) => `${n} ${n === 1 ? 'pessoa' : 'pessoas'}`;

// Per role: hires that cannot be avoided to keep the opening hours, and whether paying
// overtime or hiring more people costs less each month.
export default function StaffingAdvice({ result, data, set }) {
  const { staffing, limits, indirectRate } = result;
  const decisions = staffing.filter((s) => s.decision !== 'none');
  const spare = staffing.filter((s) => s.decision === 'none' && s.spare > 0);
  if (!decisions.length && !spare.length) return null;
  const required = staffing.reduce((s, r) => s + r.requiredHires, 0);
  const usesMinimumWage = result.summary.minimumWageCount > 0 || decisions.some((s) => s.hireSalarySource === 'minimumWage');

  return (
    <section aria-labelledby="decision-title" className="card grid gap-4">
      <h3 id="decision-title" className="m-0 flex items-center gap-2 text-xl">
        <Icon icon={faScaleBalanced} className="text-brand" />
        Hora extra ou contratar?
      </h3>

      {required > 0 && (
        <Callout tone="warning" title={`Contratação inevitável: ${people(required)}`}>
          <p>Mesmo com o máximo de hora extra permitido ({hours(limits.overtimeCap)} por dia), a equipe atual não cobre todo o horário de atendimento. Para manter o horário, é preciso contratar ao menos {people(required)} ou reduzir o horário.</p>
        </Callout>
      )}

      {decisions.map((s) => <RoleDecision key={s.roleId} advice={s} />)}

      {spare.map((s) => (
        <p key={s.roleId} className="m-0">
          <strong>{s.name}:</strong> a escala fecha com {people(s.minimumTeam)}; você tem {s.current}. A folga de {s.spare} cobre faltas, férias e picos.
        </p>
      ))}

      {decisions.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-[minmax(0,16rem)_1fr] sm:items-start">
          <NumberField
            label="Custo indireto da hora extra"
            value={Math.round(indirectRate * 100)}
            min={0}
            max={MAX_INDIRECT_RATE * 100}
            integer
            suffix="%"
            onChange={(percent) => set({ overtimeIndirectRate: percent / 100 })}
          />
          <div className="hint grid gap-1.5">
            <p className="m-0">
              Quem faz hora extra todo mês cansa mais, adoece e falta mais, erra e se acidenta mais, e a equipe fica sem folga para cobrir férias e imprevistos. Somamos {formatNumber(Math.round(indirectRate * 100))}% ao custo da hora extra para representar isso. É uma estimativa: ajuste ao que você vê na sua empresa.
              {data.overtimeIndirectRate !== null && (
                <> <button type="button" className="underline" onClick={() => set({ overtimeIndirectRate: null })}>Voltar ao padrão</button></>
              )}
            </p>
          </div>
        </div>
      )}

      {decisions.length > 0 && (
        <p className="hint m-0">
          Custos mensais de salário e hora extra (com adicional de {formatNumber(limits.overtimePremium * 100)}%). Encargos (INSS, FGTS, 13º, férias) incidem sobre os dois e não mudam a comparação; benefícios como vale-transporte e refeição pesam só na contratação.
          {usesMinimumWage && ` Sem salário informado, usamos o salário mínimo de ${formatMoney(limits.minimumWage)} (${limits.minimumWageYear}) para quem já trabalha e para as novas contratações; informe os salários para um cálculo mais preciso.`}
        </p>
      )}
    </section>
  );
}

function RoleDecision({ advice: s }) {
  if (s.decision === 'unreachable') {
    return (
      <div className="grid gap-2">
        <h4 className="m-0 text-base">{s.name}</h4>
        <p className="m-0">A equipe precisaria crescer muito para cobrir o horário. Revise o horário de funcionamento ou quantas pessoas a função precisa ao mesmo tempo.</p>
      </div>
    );
  }
  const { best, options } = s;
  const first = options[0];
  const last = options.at(-1);
  const savings = Math.max(first.total, last.total) - best.total;
  const salaryNote = s.hireSalarySource === 'role' ? 'média salarial da função' : 'salário mínimo';
  const verdict = {
    overtime: s.requiredHires > 0
      ? `Contrate ${people(s.requiredHires)} (obrigatório) e cubra o resto com hora extra.`
      : 'Vale mais pagar hora extra.',
    hire: s.requiredHires === s.hires
      ? `Contrate ${people(s.hires)}: é o mínimo para cobrir o horário e já zera a hora extra.`
      : `Vale mais contratar ${people(s.hires)} e zerar a hora extra.`,
    mixed: `Vale mais contratar ${people(best.hires)} e manter um pouco de hora extra.`,
  }[s.decision];

  const label = (o) => {
    if (o.hires === s.hires && o.overtimeMinutes < 1) return o.hires ? `Contratar ${o.hires} e zerar a hora extra` : 'Sem hora extra';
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
    salaries: o.salaryCost > 0 ? formatMoney(o.salaryCost) : '—',
    overtime: o.overtimeMinutes >= 1 ? `${hours(o.overtimeMinutes)} · ${formatMoney(o.overtimeCost)}` : '—',
    indirect: o.indirectCost > 0 ? formatMoney(o.indirectCost) : '—',
    total: <strong>{formatMoney(o.total)}</strong>,
  }));

  return (
    <div className="grid gap-2">
      <h4 className="m-0 text-base">{s.name} <span className="font-normal text-muted">({s.current} hoje)</span></h4>
      <p className="m-0">
        <strong>{verdict}</strong>
        {savings >= 1 && ` Economia de ${formatMoney(savings)}/mês frente à opção mais cara.`}
        {s.hires > 0 && ` Cada nova pessoa custa ${formatMoney(s.hireSalary)}/mês (${salaryNote}).`}
      </p>
      <DataTable
        caption={`Custo mensal de cada opção para ${s.name}`}
        captionHidden
        columns={[
          { key: 'option', label: 'Opção', rowHeader: true },
          { key: 'salaries', label: 'Novos salários', numeric: true },
          { key: 'overtime', label: 'Hora extra', numeric: true },
          { key: 'indirect', label: 'Custo indireto', numeric: true },
          { key: 'total', label: 'Total/mês', numeric: true },
        ]}
        rows={rows}
      />
    </div>
  );
}
