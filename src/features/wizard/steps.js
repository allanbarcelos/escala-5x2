import OperationStep from '../steps/operation/OperationStep.jsx';
import ScheduleStep from '../steps/schedule/ScheduleStep.jsx';
import SectorStep from '../steps/sector/SectorStep.jsx';
import TeamStep from '../steps/team/TeamStep.jsx';
import { operationBlocker } from './validation.js';

// Add, remove or reorder steps here; titles and intros live in form-text.json (steps.<id>).
// canLeave(data) returns the message that blocks going forward, or null.
export const STEPS = [
  { id: 'sector', Component: SectorStep, canLeave: (data) => (data.activityId ? null : 'Escolha o ramo e a atividade para continuar.') },
  { id: 'operation', Component: OperationStep, canLeave: operationBlocker },
  { id: 'team', Component: TeamStep, canLeave: (data) => (data.employees.length ? null : 'Cadastre ao menos um funcionário para montar a escala.') },
  { id: 'schedule', Component: ScheduleStep, isResult: true },
];
