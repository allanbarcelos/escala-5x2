import { Icon } from '../../../components/ui/index.js';
import { faCircleInfo } from '../../../components/ui/icons.js';
import { useServices } from '../../../hooks/useServices.js';
import { formatDuration } from '../../../lib/time.js';
import { mondayOf } from '../../../services/FormStateService.js';
import { operationErrors } from '../../wizard/validation.js';
import DaysTable from './DaysTable.jsx';
import HolidaysEditor from './HolidaysEditor.jsx';
import RolesEditor from './RolesEditor.jsx';
import ScheduleSettings from './ScheduleSettings.jsx';

function addDays(iso, days) {
  const date = new Date(`${iso}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export default function OperationStep({ data, set }) {
  const { calculator, referenceDate } = useServices();
  const { limits } = calculator.context(data);
  const alternating = limits.regime.kind === 'alternating';
  const shift = formatDuration(alternating ? limits.shiftMinutes : limits.dailyMinutes);
  const errors = operationErrors(data);
  const defaultStart = mondayOf(referenceDate);
  const start = data.startDate ?? defaultStart;
  return (
    <>
      <DaysTable days={data.days} errors={errors.days} onChange={(days) => set({ days })} />
      <RolesEditor roles={data.roles} employees={data.employees} errors={errors} onChange={(patch) => set(patch)} />
      <p className="hint flex gap-2">
        <Icon icon={faCircleInfo} className="mt-1 text-info" />
        <span>Cada pessoa trabalha {shift} por dia nesta escala{alternating ? ' (plantão)' : ', mais o intervalo'}. Se a empresa fica aberta mais tempo que isso, a escala cria turnos que se revezam.</span>
      </p>
      <HolidaysEditor holidays={data.holidays ?? { mode: 'closed', custom: [] }} from={start} to={addDays(start, 364)} errors={errors.holidays} onChange={(holidays) => set({ holidays })} />
      <ScheduleSettings startDate={data.startDate} defaultStart={defaultStart} collectiveAgreement={data.collectiveAgreement} onChange={(patch) => set(patch)} />
    </>
  );
}
