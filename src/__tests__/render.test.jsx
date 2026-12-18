import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import App from '../App.jsx';
import ServicesProvider from '../context/ServicesProvider.jsx';
import { STEPS } from '../features/wizard/steps.js';
import { formFor, servicesOn } from '../services/__tests__/helpers.js';

const services = servicesOn();
const [SectorStep, , , ScheduleStep] = STEPS.map((s) => s.Component);
const render = (node) => renderToString(<ServicesProvider services={services}>{node}</ServicesProvider>);

describe('rendering', () => {
  it('renders the whole page with the privacy notice', () => {
    globalThis.localStorage = { getItem: () => null, setItem: () => {} };
    const html = render(<App />);
    expect(html).toContain('Escala 5x2');
    expect(html).toContain('ficam só no seu navegador');
    expect(html).toContain('Fontes oficiais');
    expect(html).not.toMatch(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u);
  });

  it('renders every step with a filled form', () => {
    const data = formFor(services, 'comercio', 'supermercado', [5, 2]);
    data.employees[0].unavailableDays[2] = true;
    data.employees[1].fixedRestDay = 6;
    const result = services.calculator.calculate(data);
    for (const { Component } of STEPS) {
      const html = render(<Component data={data} set={() => {}} setData={() => {}} result={result} onReset={() => {}} />);
      expect(html.length).toBeGreaterThan(100);
    }
    const schedule = render(<ScheduleStep data={data} result={result} />);
    expect(schedule).toMatch(/Semana (<!-- -->)?1/);
    expect(schedule).toContain('Folga');
    expect(schedule).toContain('Presentes / necessários');
    expect(schedule).toContain('Baixar escala (.xlsx)');
    expect(schedule).toContain('role="tablist"');
  });

  it('renders 12x36 and 24-hour schedules', () => {
    const data = formFor(services, 'saude', 'hospital', [4, 3]);
    const html = render(<ScheduleStep data={data} result={services.calculator.calculate(data)} />);
    expect(html).toMatch(/19:00(<!-- -->)?–(<!-- -->)?07:00/);
  });

  it('starts empty and asks for the activity', () => {
    const data = services.formDefaults.defaults();
    const html = render(<SectorStep data={data} setData={() => {}} result={services.calculator.calculate(data)} />);
    expect(html).toContain('Ramo da empresa');
    expect(html).toContain('type="radio"');
  });
});
