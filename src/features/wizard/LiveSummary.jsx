import { Icon } from '../../components/ui/index.js';
import { faLock, faTrashCan } from '../../components/ui/icons.js';
import { useAnimatedNumber } from '../../hooks/useAnimatedNumber.js';
import { useFeedback } from '../../hooks/useFeedback.js';
import { formatMoney, formatNumber, formatPercent } from '../../lib/format.js';

export default function LiveSummary({ data, result, onReset }) {
  const { confirm } = useFeedback();
  const { summary } = result;
  const uncovered = Math.round(summary.monthlyUncoveredMinutes / 60);
  const overtime = Math.round(summary.monthlyOvertimeMinutes / 60);
  const animated = useAnimatedNumber(result.ready ? overtime : 0);
  const row = 'flex items-center justify-between gap-3 border-b border-dashed border-line py-2 text-sm last:border-0';

  const reset = async () => {
    if (await confirm({
      title: 'Apagar tudo e recomeçar?',
      message: 'Ramo, horários, funções e funcionários serão apagados deste navegador. Isso não pode ser desfeito.',
      confirmLabel: 'Apagar tudo',
      danger: true,
    })) onReset();
  };

  return (
    <aside className="card sticky top-24 grid gap-3 no-print" aria-labelledby="live-title">
      <h2 id="live-title" className="m-0 text-base text-muted">Escala até agora</h2>
      {result.ready ? (
        <>
          <p className="m-0">
            <span className="tabular text-4xl font-extrabold text-brand">{formatNumber(Math.round(animated))} h</span>
            <span className="text-muted"> de hora extra/mês</span>
          </p>
          {/* Screen readers get the final value once, not every animation frame. */}
          <p className="sr-only" aria-live="polite" aria-atomic="true">{formatNumber(overtime)} horas de hora extra por mês, {formatPercent(summary.coverage)} do horário coberto.</p>
          <ul className="m-0 list-none p-0">
            <li className={row}><span>Funcionários</span><strong className="tabular">{data.employees.length}</strong></li>
            <li className={row}><span>Cobertura do horário</span><strong className="tabular">{formatPercent(summary.coverage)}</strong></li>
            {summary.monthlyOvertimeCost > 0 && <li className={row}><span>Custo da hora extra</span><strong className="tabular">{formatMoney(summary.monthlyOvertimeCost)}/mês</strong></li>}
            <li className={row}><span>Horário descoberto</span><strong className="tabular">{formatNumber(uncovered)} h/mês</strong></li>
          </ul>
        </>
      ) : (
        <p className="hint">O resumo aparece quando você escolhe a atividade e cadastra o primeiro funcionário.</p>
      )}
      <p className="hint flex items-center gap-2"><Icon icon={faLock} className="text-ok" /> Dados salvos só neste navegador.</p>
      {(data.activityId || data.employees.length > 0) && (
        <button type="button" className="btn btn-danger btn-sm" onClick={reset}>
          <Icon icon={faTrashCan} />
          Apagar tudo e recomeçar
        </button>
      )}
    </aside>
  );
}
