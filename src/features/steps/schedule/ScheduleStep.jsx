import { useState } from 'react';
import { Callout, ContentCallout, Icon } from '../../../components/ui/index.js';
import { faCalendarWeek, faFileExcel, faPrint } from '../../../components/ui/icons.js';
import { useFeedback } from '../../../hooks/useFeedback.js';
import { useServices } from '../../../hooks/useServices.js';
import { downloadFile } from '../../../lib/download.js';
import { formatDate } from '../../../lib/format.js';
import { formatDuration } from '../../../lib/time.js';
import { writeXlsx } from '../../../lib/xlsx.js';
import { addDays } from '../../../services/ScheduleCalculator.js';
import IssuesList from './IssuesList.jsx';
import PeopleTable from './PeopleTable.jsx';
import ScheduleTools from '../../scenarios/ScheduleTools.jsx';
import ScheduleGrid from './ScheduleGrid.jsx';
import ScheduleHero from './ScheduleHero.jsx';
import StaffingAdvice from './StaffingAdvice.jsx';

export default function ScheduleStep({ result, data, set }) {
  const { spreadsheets, meta } = useServices();
  const { notify } = useFeedback();
  const [exporting, setExporting] = useState(false);
  if (!result.ready) {
    return <Callout tone="warning" title="Falta pouco"><p>Escolha a atividade e cadastre ao menos um funcionário para montar a escala.</p></Callout>;
  }
  const { upcoming, limits } = result;

  const exportSchedule = async () => {
    setExporting(true);
    try {
      downloadFile('escala-5x2.xlsx', await writeXlsx(spreadsheets.scheduleModel(result, addDays)));
      notify('Escala baixada em planilha do Excel.');
    } catch (error) {
      notify(`Não foi possível gerar a planilha: ${error.message}`, { tone: 'warning' });
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="grid gap-6">
      <ScheduleHero result={result} />
      <StaffingAdvice result={result} data={data} set={set} />
      <IssuesList issues={result.issues} />

      <section aria-labelledby="grid-title" className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 id="grid-title" className="m-0 flex items-center gap-2 text-xl">
            <Icon icon={faCalendarWeek} className="text-brand" />
            Escala {result.schedule.weeks > 1 ? `(ciclo de ${result.schedule.weeks} semanas, depois se repete)` : '(toda semana igual)'}
          </h3>
          <div className="flex flex-wrap gap-2 no-print">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => window.print()}>
              <Icon icon={faPrint} />
              Imprimir
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={exportSchedule} disabled={exporting}>
              <Icon icon={faFileExcel} />
              {exporting ? 'Gerando…' : 'Baixar escala (.xlsx)'}
            </button>
          </div>
        </div>
        <p className="hint">
          {limits.regime.kind === 'alternating'
            ? `12x36: plantões de ${formatDuration(limits.shiftMinutes)} em dias alternados, média de até ${limits.weeklyMinutes / 60} h por semana; intervalo observado ou indenizado.`
            : `${limits.regime.short}: até ${formatDuration(limits.dailyMinutes)} de trabalho por dia e ${limits.weeklyMinutes / 60} h por semana, ${limits.restDays} repousos semanais. Os horários incluem o intervalo de refeição, escalonado entre quem está no mesmo turno.`}
          {' '}{result.holidayMode === 'open'
            ? 'Nos feriados a escala segue igual; o feriado trabalhado entra no custo em dobro (veja o calendário do mês).'
            : 'Nos feriados a empresa fecha: quem estava escalado folga, sem desconto.'}
        </p>
        <ScheduleGrid result={result} data={data} set={set} />
      </section>

      <PeopleTable result={result} />
      <ScheduleTools result={result} data={data} set={set} />

      {upcoming && (
        <div className="grid gap-2">
          <ContentCallout
            id="upcoming"
            vars={{ weeklyHours: upcoming.weeklyHours, date: formatDate(upcoming.validFrom), daily: formatDuration(upcoming.dailyMinutes) }}
          />
          <a className="btn btn-ghost btn-sm w-fit no-underline no-print" href={`?data=${upcoming.validFrom}`}>Ver com as regras de {formatDate(upcoming.validFrom)}</a>
        </div>
      )}
      <ContentCallout id="agreementFirst" />
      {meta.sisterSite && (
        <p className="hint">
          Quer saber o custo total de uma nova contratação (encargos, férias, 13º)? Use o <a href={meta.sisterSite.url} target="_blank" rel="noreferrer">{meta.sisterSite.name}<span className="sr-only"> (abre em nova aba)</span></a>.
        </p>
      )}
    </div>
  );
}
