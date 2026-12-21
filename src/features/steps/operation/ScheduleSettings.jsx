import { useState } from 'react';
import { ChoiceGroup } from '../../../components/ui/index.js';
import { formatDate } from '../../../lib/format.js';
import { isValidIsoDate } from '../../../lib/referenceDate.js';
import { mondayOf } from '../../../services/FormStateService.js';

const AGREEMENT = [
  { value: 'no', label: 'Não', description: 'A escala segue a lei e a decisão do STF em vigor.' },
  { value: 'yes', label: 'Sim', description: 'Na 12x36, o que passar do limite semanal é compensado em vez de pago; os repousos podem ser compensados dentro do ciclo (média de 2 por semana, nunca mais de 6 dias seguidos); e o comércio pode abrir em feriados.' },
];

// When the cycle starts and whether a collective agreement on working time applies.
export default function ScheduleSettings({ startDate, defaultStart, collectiveAgreement, onChange }) {
  const [snapped, setSnapped] = useState(null);
  const pick = (value) => {
    if (!value) {
      setSnapped(null);
      onChange({ startDate: null });
      return;
    }
    if (!isValidIsoDate(value)) return;
    const monday = mondayOf(value);
    setSnapped(monday !== value ? `${formatDate(value)} não é segunda-feira: a escala começa em ${formatDate(monday)}, a segunda-feira daquela semana.` : null);
    onChange({ startDate: monday });
  };

  return (
    <fieldset className="panel">
      <legend>Início e acordo coletivo</legend>
      <div className="grid gap-1.5">
        <label htmlFor="start-date" className="label">Início da escala</label>
        <p id="start-date-hint" className="hint">
          A escala começa sempre numa segunda-feira; se escolher outro dia, usamos a segunda-feira daquela semana. Em branco, começa em {formatDate(defaultStart)}.
        </p>
        <input
          id="start-date"
          type="date"
          className="input w-fit"
          value={startDate ?? ''}
          aria-describedby={snapped ? 'start-date-hint start-date-note' : 'start-date-hint'}
          onChange={(e) => pick(e.target.value)}
        />
        {snapped && <p id="start-date-note" className="m-0 text-sm font-semibold text-muted" role="status">{snapped}</p>}
      </div>
      <ChoiceGroup
        legend="A empresa tem acordo ou convenção coletiva que trata da jornada?"
        name="collective-agreement"
        hint="Veja na convenção da sua categoria (no [Sistema Mediador](source:mediador)) se há cláusula sobre 12x36, compensação ou banco de horas. Na dúvida, marque Não."
        value={collectiveAgreement ? 'yes' : 'no'}
        onChange={(v) => onChange({ collectiveAgreement: v === 'yes' })}
        options={AGREEMENT}
        columns={2}
      />
    </fieldset>
  );
}
