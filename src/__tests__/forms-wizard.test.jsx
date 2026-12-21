import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import ServicesProvider from '../context/ServicesProvider.jsx';
import OperationStep from '../features/steps/operation/OperationStep.jsx';
import EmployeeCard from '../features/steps/team/EmployeeCard.jsx';
import { STEPS } from '../features/wizard/steps.js';
import { undoImport, undoRoleRemoval } from '../features/wizard/undo.js';
import { nextFreeNames, operationErrors } from '../features/wizard/validation.js';
import { formFor, servicesOn } from '../services/__tests__/helpers.js';

const services = servicesOn();
const render = (node) => renderToString(<ServicesProvider services={services}>{node}</ServicesProvider>);
const canLeaveOperation = STEPS.find((s) => s.id === 'operation').canLeave;

describe('operation step validation', () => {
  it('lets a valid form through', () => {
    expect(canLeaveOperation(formFor(services, 'comercio', 'supermercado', []))).toBeNull();
  });

  it('blocks empty or invalid opening hours, equal band ends, bad role names and holiday dates', () => {
    const data = formFor(services, 'comercio', 'supermercado', []);
    data.days[0] = { open: true, from: '', to: '18:00' };
    data.days[1] = { open: false, from: '', to: '' };
    data.roles[0].bands = [{ id: 'b1', from: '12:00', to: '12:00', staff: 2 }];
    data.roles[1].name = `  ${data.roles[0].name.toUpperCase()} `;
    data.roles.push({ id: 'blank', name: '  ', minStaff: 1, bands: [] });
    data.holidays = { mode: 'open', custom: [{ id: 'h1', date: '2027-02-30', name: 'x' }] };
    const errors = operationErrors(data);
    expect(Object.keys(errors.days)).toEqual(['0']);
    expect(errors.bands.b1).toMatch(/iguais/);
    expect(errors.roles[data.roles[1].id]).toMatch(/Já existe/);
    expect(errors.roles.blank).toMatch(/nome/);
    expect(errors.roles[data.roles[0].id]).toBeUndefined();
    expect(errors.holidays.h1).toMatch(/data válida/);
    expect(canLeaveOperation(data)).toMatch(/segunda-feira/);
    const html = render(<OperationStep data={data} set={() => {}} />);
    expect(html).toContain('Já existe uma função com este nome');
    expect(html).toContain('Informe uma data válida');
    expect(html).toContain('Feriados nacionais');
    expect(html).toContain('Natal');
    expect(html).toContain('acordo ou convenção coletiva');
    expect(html).toContain('Início da escala');
  });

  it('still asks for at least one open day first', () => {
    const data = formFor(services, 'comercio', 'supermercado', []);
    data.days = data.days.map((d) => ({ ...d, open: false }));
    expect(canLeaveOperation(data)).toMatch(/ao menos um dia/);
  });
});

describe('quick add names', () => {
  it('never repeats a name, skipping the numbers taken', () => {
    expect(nextFreeNames('Caixa', ['Caixa 1', 'caixa 3', 'Ana'], 3)).toEqual(['Caixa 2', 'Caixa 4', 'Caixa 5']);
  });
});

describe('undo', () => {
  it('undoing a role removal keeps edits made meanwhile', () => {
    const data = formFor(services, 'comercio', 'supermercado', [1, 2]);
    const [first, second] = data.roles;
    const moved = data.employees.filter((e) => e.roleId === second.id).map((e) => e.id);
    const removed = { ...data, roles: [first, ...data.roles.slice(2)], employees: data.employees.map((e) => (e.roleId === second.id ? { ...e, roleId: first.id } : e)) };
    // Meanwhile: a new hire and a changed opening hour.
    const later = { ...removed, employees: [...removed.employees, { ...removed.employees[0], id: 'new', name: 'Nova' }], days: removed.days.map((d, i) => (i === 0 ? { ...d, from: '07:00' } : d)) };
    const undone = undoRoleRemoval(later, { role: second, index: 1, movedIds: moved, fallbackId: first.id });
    expect(undone.roles.map((r) => r.id)).toEqual(data.roles.map((r) => r.id));
    expect(undone.employees.filter((e) => e.roleId === second.id).map((e) => e.id)).toEqual(moved);
    expect(undone.employees.some((e) => e.id === 'new')).toBe(true);
    expect(undone.days[0].from).toBe('07:00');
  });

  it('undoing an import keeps people added and fields edited after it', () => {
    const before = formFor(services, 'comercio', 'farmacia', [1, 1]);
    const imported = { ...formFor(services, 'comercio', 'supermercado', [3]), employees: formFor(services, 'comercio', 'supermercado', [3]).employees.map((e) => ({ ...e, id: `imp-${e.id}` })) };
    const added = { ...imported.employees[0], id: 'after', name: 'Depois' };
    const now = { ...imported, employees: [...imported.employees, added], collectiveAgreement: true };
    const undone = undoImport(before, imported, now);
    expect(undone.activityId).toBe('farmacia');
    expect(undone.days).toBe(before.days);
    expect(undone.collectiveAgreement).toBe(true);
    expect(undone.employees.map((e) => e.id)).toEqual([...before.employees.map((e) => e.id), 'after']);
    expect(undone.employees.every((e) => undone.roles.some((r) => r.id === e.roleId))).toBe(true);
  });
});

describe('employee card', () => {
  it('shows the new fields and hides the fixed rest day in 12x36', () => {
    const data = formFor(services, 'saude', 'hospital', [1]);
    const employee = { ...data.employees[0], salary: 0, minor: true };
    const card = (limits) => render(<EmployeeCard employee={employee} roles={data.roles} limits={limits} open onToggle={() => {}} onChange={() => {}} onRemove={() => {}} />);
    const alternating = services.calculator.context({ ...data, regime: '12x36' }).limits;
    const html = card(alternating);
    expect(html).toContain('Sexo');
    expect(html).toContain('Menor de 18 anos');
    expect(html).toContain('Ausente (férias ou afastamento)');
    expect(html).toContain('não há folga fixa');
    expect(html).not.toContain('Sem folga fixa (a escala decide)');
    // A blank salary stays blank (it means the minimum wage), not "0".
    expect(html).toMatch(/placeholder="Salário mínimo"[^>]*value=""|value=""[^>]*placeholder="Salário mínimo"/);
    expect(card(services.calculator.context({ ...data, regime: '5x2' }).limits)).toContain('Sem folga fixa (a escala decide)');
  });
});
