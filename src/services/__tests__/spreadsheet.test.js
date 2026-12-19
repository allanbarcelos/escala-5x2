import { describe, expect, it } from 'vitest';
import { readXlsx, writeXlsx } from '../../lib/xlsx.js';
import { addDays } from '../ScheduleCalculator.js';
import { number, time, yesNo } from '../SpreadsheetService.js';
import { formFor, servicesOn } from './helpers.js';

const services = servicesOn();
const sheets = services.spreadsheets;
const t = services.repositories.formText.spreadsheet();

// The model as a book of plain rows, as readXlsx returns it, without going through a file.
function bookOf(model) {
  const book = {};
  for (const sheet of model.sheets) {
    book[sheet.name] = [sheet.columns.map((c) => c.header), ...sheet.rows.map((r) => r.map((c) => (c && typeof c === 'object' ? c.value : c)))];
  }
  return book;
}

describe('spreadsheet cells', () => {
  it('reads numbers, times and yes/no the way people type them', () => {
    expect(number('36,5')).toBe(36.5);
    expect(number('R$ 2.500,00')).toBe(2500);
    expect(number(42)).toBe(42);
    expect(number('abc')).toBeNull();
    expect(time('8:00')).toBe('08:00');
    expect(time('08h30')).toBe('08:30');
    expect(time(0.75)).toBe('18:00');
    expect(time(new Date(Date.UTC(1899, 11, 30, 22, 15)))).toBe('22:15');
    expect(time('25:00')).toBeNull();
    expect(yesNo('Sim', t)).toBe(true);
    expect(yesNo('x', t)).toBe(true);
    expect(yesNo('não', t)).toBe(false);
    expect(yesNo('', t)).toBe(false);
    expect(yesNo('talvez', t)).toBeNull();
  });
});

describe('registration spreadsheet', () => {
  it('round-trips the registration through the model', () => {
    const data = formFor(services, 'comercio', 'supermercado', [3, 2]);
    data.employees[0].fixedRestDay = 2;
    data.employees[1].unavailableDays[5] = true;
    data.employees[2].shiftPreference = 'late';
    data.employees[3].salary = 2100.5;
    data.roles[0].bands = [{ id: 'b1', from: '11:30', to: '14:30', staff: 4 }, { id: 'b2', from: '22:00', to: '06:00', staff: 1 }];
    const { data: back, report } = sheets.parseRegistration(bookOf(sheets.registrationModel(data)), services.formDefaults.defaults());
    expect(report.errors).toEqual([]);
    expect(report.warnings).toEqual([]);
    expect(back.activityId).toBe('supermercado');
    expect(back.roles.map((r) => [r.name, r.minStaff])).toEqual(data.roles.map((r) => [r.name, r.minStaff]));
    const bands = (roles) => roles.map((r) => r.bands.map(({ id: _id, ...b }) => b));
    expect(bands(back.roles)).toEqual(bands(data.roles));
    expect(back.days).toEqual(data.days);
    const strip = (list, roles) => list.map(({ id: _id, roleId, ...e }) => ({ ...e, role: roles.find((r) => r.id === roleId).name }));
    expect(strip(back.employees, back.roles)).toEqual(strip(data.employees, data.roles));
  });

  it('accepts a filled template with free text and reports what it fixed', () => {
    const data = formFor(services, 'alimentacao', 'restaurante', []);
    const book = bookOf(sheets.registrationModel(data, { template: true }));
    const rows = book[t.sheets.employees];
    rows.push(['Ana', data.roles[0].name, '36,5', 'R$ 1.800,00', 'Fechamento', 'domingo', 'Sim']);
    rows.push(['', 'Garçom chefe', 50]);
    rows.push(['Bia', '', 'quarenta', null, 'tarde', 'feriado']);
    rows.push([null, null]);
    const { data: back, report } = sheets.parseRegistration(book, data);
    expect(back.employees).toHaveLength(3);
    expect(back.employees[0]).toMatchObject({ name: 'Ana', weeklyHours: 36.5, salary: 1800, shiftPreference: 'late', fixedRestDay: 6 });
    expect(back.employees[0].unavailableDays[0]).toBe(true);
    expect(back.roles.some((r) => r.name === 'Garçom chefe')).toBe(true);
    expect(back.employees[1].weeklyHours).toBe(44);
    expect(report.rolesCreated).toEqual(['Garçom chefe']);
    expect(report.warnings.map((w) => w.row)).toEqual([3, 3, 3, 4, 4, 4, 4]);
  });

  it('rejects a spreadsheet that is not the template', () => {
    expect(() => sheets.parseRegistration({ Planilha1: [['a']] }, services.formDefaults.defaults())).toThrow(/Funcionários/);
    const { report } = sheets.parseRegistration({ [t.sheets.employees]: [['Nome']] }, services.formDefaults.defaults());
    expect(report.employees).toBe(0);
    expect(report.errors).toHaveLength(1);
  });

  it('writes a real .xlsx with dropdown lists and reads it back', async () => {
    const data = formFor(services, 'comercio', 'farmacia', [2, 1]);
    data.employees[0].name = 'Zé da Farmácia';
    const blob = await writeXlsx(sheets.registrationModel(data));
    const book = await readXlsx(await blob.arrayBuffer());
    expect(Object.keys(book)).toEqual(Object.values({ a: t.sheets.instructions, b: t.sheets.employees, c: t.sheets.roles, f: t.sheets.bands, d: t.sheets.hours, e: t.sheets.company }));
    const { data: back, report } = sheets.parseRegistration(book, services.formDefaults.defaults());
    expect(report.errors).toEqual([]);
    expect(back.employees.map((e) => e.name)).toEqual(data.employees.map((e) => e.name));
    expect(back.activityId).toBe('farmacia');
  });

  it('exports the finished schedule with every week, coverage and summary', async () => {
    const data = formFor(services, 'comercio', 'supermercado', [6, 3]);
    const result = services.calculator.calculate(data);
    const model = sheets.scheduleModel(result, addDays);
    expect(model.sheets.map((s) => s.name)).toEqual([t.sheets.schedule, t.sheets.coverage, t.sheets.summary]);
    const headings = model.sheets[0].rows.filter((r) => r.heading);
    expect(headings).toHaveLength(result.schedule.weeks);
    expect(model.sheets[0].rows.length).toBe(result.schedule.weeks * (1 + data.employees.length));
    const book = await readXlsx(await (await writeXlsx(model)).arrayBuffer());
    expect(book[t.sheets.schedule].flat()).toContain('Folga');
  });
});
