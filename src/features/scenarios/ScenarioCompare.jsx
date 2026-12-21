import { useMemo } from 'react';
import { useServices } from '../../hooks/useServices.js';
import { formatMoney, formatNumber, formatPercent } from '../../lib/format.js';
import { figuresOf } from './scenarioStore.js';

const hours = (minutes) => `${formatNumber(Math.round(minutes / 6) / 10)} h`;

// Rows of the comparison: label, how to show the value, and whether less is better.
const ROWS = [
  { key: 'people', label: 'Pessoas na escala', show: (v) => formatNumber(v) },
  { key: 'coverage', label: 'Horário coberto', show: (v) => formatPercent(v), better: 'high' },
  { key: 'overtimeMinutes', label: 'Hora extra por mês', show: hours, better: 'low' },
  { key: 'overtimeCost', label: 'Custo da hora extra por mês', show: (v) => formatMoney(v), better: 'low' },
  { key: 'requiredHires', label: 'Contratações inevitáveis', show: (v) => formatNumber(v), better: 'low' },
  { key: 'uncoveredMinutes', label: 'Sem cobertura mínima por mês', show: hours, better: 'low' },
  { key: 'errors', label: 'Problemas legais (erros)', show: (v) => formatNumber(v), better: 'low' },
];

// The current form and up to three saved scenarios side by side.
export default function ScenarioCompare({ result, scenarios }) {
  const { calculator, formState } = useServices();
  const columns = useMemo(() => [
    { id: 'atual', name: 'Atual', figures: figuresOf(result) },
    ...scenarios.map((s) => ({ id: s.id, name: s.name, figures: figuresOf(calculator.calculate(formState.restore(s.data))) })),
  ], [calculator, formState, result, scenarios]);

  const best = (row) => {
    if (!row.better) return null;
    const values = columns.map((c) => c.figures?.[row.key]).filter((v) => Number.isFinite(v));
    if (values.length < 2) return null;
    const target = row.better === 'low' ? Math.min(...values) : Math.max(...values);
    // No highlight when every column ties.
    return values.every((v) => Math.abs(v - target) < 1e-9) ? null : target;
  };

  return (
    <div className="overflow-x-auto rounded-xl border border-line" tabIndex={0} role="region" aria-label="Comparação de cenários">
      <table className="w-full min-w-[520px] border-collapse text-sm">
        <caption className="p-3 text-left font-bold">Comparação (médias mensais do ciclo)</caption>
        <thead>
          <tr>
            <th scope="col" className="px-2 py-2 text-left text-xs uppercase text-muted">Indicador</th>
            {columns.map((c) => <th key={c.id} scope="col" className="px-2 py-2 text-right">{c.name}</th>)}
          </tr>
        </thead>
        <tbody>
          {ROWS.map((row) => {
            const target = best(row);
            return (
              <tr key={row.key}>
                <th scope="row" className="border-t border-line px-2 py-1.5 text-left font-semibold">{row.label}</th>
                {columns.map((c) => {
                  const value = c.figures?.[row.key];
                  const isBest = target !== null && Number.isFinite(value) && Math.abs(value - target) < 1e-9;
                  return (
                    <td key={c.id} className={`border-t border-line px-2 py-1.5 text-right tabular ${isBest ? 'font-bold text-ok' : ''}`}>
                      {c.figures ? row.show(value) : '—'}
                      {isBest && <span className="sr-only"> (melhor)</span>}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
