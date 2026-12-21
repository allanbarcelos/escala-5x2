import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import ServicesProvider from './context/ServicesProvider.jsx';
import ScenarioCompare from './features/scenarios/ScenarioCompare.jsx';
import ScenariosPanel from './features/scenarios/ScenariosPanel.jsx';
import ScheduleTools from './features/scenarios/ScheduleTools.jsx';
import IndividualSchedule from './features/steps/schedule/IndividualSchedule.jsx';
import MonthCalendar from './features/steps/schedule/MonthCalendar.jsx';
import { formFor, servicesOn } from './services/__tests__/helpers.js';

const services = servicesOn();
const render = (node) => renderToString(<ServicesProvider services={services}>{node}</ServicesProvider>);
const data = formFor(services, 'comercio', 'supermercado', [5, 2]);
const result = services.calculator.calculate(data);

describe('schedule tools rendering', () => {
  it('renders the month calendar with holidays', () => {
    const html = render(<MonthCalendar result={result} data={data} />);
    expect(html).toContain('<table');
    expect(html).toContain('dezembro de 2026');
    expect(html).toContain('Feriado: Natal');
  });

  it('renders one person schedule with its actions', () => {
    const html = render(<IndividualSchedule result={result} data={data} />);
    expect(html).toContain('Copiar texto');
    expect(html).toContain('https://wa.me/?text=');
    expect(html).toContain('Baixar agenda (.ics)');
    expect(html).toContain('individual-print');
  });

  it('renders scenarios, the comparison and the tabs', () => {
    globalThis.localStorage = { getItem: () => null, setItem: () => {} };
    expect(render(<ScenariosPanel result={result} data={data} set={() => {}} />)).toContain('Salvar cenário');
    const compare = render(<ScenarioCompare result={result} scenarios={[{ id: 's1', name: 'Plano B', savedAt: '2026-12-01T00:00:00Z', data: formFor(services, 'comercio', 'supermercado', [6, 2]) }]} />);
    expect(compare).toContain('Plano B');
    expect(compare).toContain('Horário coberto');
    const tools = render(<ScheduleTools result={result} data={data} set={() => {}} />);
    expect(tools).toContain('role="tablist"');
    expect(tools).toContain('Calendário do mês');
  });
});
