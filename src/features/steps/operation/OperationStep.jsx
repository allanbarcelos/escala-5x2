import { Icon } from '../../../components/ui/index.js';
import { faCircleInfo } from '../../../components/ui/icons.js';
import { useServices } from '../../../hooks/useServices.js';
import { formatDuration } from '../../../lib/time.js';
import DaysTable from './DaysTable.jsx';
import RolesEditor from './RolesEditor.jsx';

export default function OperationStep({ data, set }) {
  const { calculator } = useServices();
  const { limits } = calculator.context(data);
  const alternating = limits.regime.kind === 'alternating';
  const shift = formatDuration(alternating ? limits.shiftMinutes : limits.dailyMinutes);
  return (
    <>
      <DaysTable days={data.days} onChange={(days) => set({ days })} />
      <RolesEditor roles={data.roles} employees={data.employees} onChange={(patch) => set(patch)} />
      <p className="hint flex gap-2">
        <Icon icon={faCircleInfo} className="mt-1 text-info" />
        <span>Cada pessoa trabalha {shift} por dia nesta escala{alternating ? ' (plantão)' : ', mais o intervalo'}. Se a empresa fica aberta mais tempo que isso, a escala cria turnos que se revezam.</span>
      </p>
    </>
  );
}
