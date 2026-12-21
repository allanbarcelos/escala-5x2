import { describe, expect, it } from 'vitest';
import { readXlsx, writeXlsx } from '../../lib/xlsx.js';
import { addDays } from '../ScheduleCalculator.js';
import { date, number, time, yesNo } from '../SpreadsheetService.js';
import { parseInput, parseNumber } from '../../lib/parseNumber.js';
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
    expect(number('2.500')).toBe(2500);
    expect(number('R$ 1.621,50')).toBe(1621.5);
    expect(number('1.621,5')).toBe(1621.5);
    expect(number('1874.36')).toBe(1874.36);
    expect(number('1e5')).toBeNull();
    expect(number('1,2,3')).toBeNull();
    expect(number(new Date(Date.UTC(2027, 0, 25)))).toBeNull();
    expect(date('25/01/2027')).toBe('2027-01-25');
    expect(date('2027-01-25')).toBe('2027-01-25');
    expect(date(new Date(Date.UTC(2027, 0, 25)))).toBe('2027-01-25');
    expect(date(46412)).toBe('2027-01-25');
    expect(date('31/02/2027')).toBeNull();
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

  it('parses numbers in form fields with the same rules', () => {
    expect(parseInput('2.500')).toBe(2500);
    expect(parseInput('R$ 1.621,50')).toBe(1621.5);
    expect(parseInput('1e5')).toBe(0);
    expect(parseNumber('1e5')).toBeNull();
    expect(parseNumber('')).toBeNull();
    expect(parseNumber('36,5')).toBe(36.5);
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
    expect(report.errors).toEqual([]);
    expect(back.employees).toHaveLength(3);
    expect(back.employees[0]).toMatchObject({ name: 'Ana', weeklyHours: 36.5, salary: 1800, shiftPreference: 'late', fixedRestDay: 6 });
    expect(back.employees[0].unavailableDays[0]).toBe(true);
    expect(back.roles.some((r) => r.name === 'Garçom chefe')).toBe(true);
    expect(back.employees[1].weeklyHours).toBe(services.limits.resolve().legalWeeklyMinutes / 60);
    expect(report.rolesCreated).toEqual(['Garçom chefe']);
    expect(report.warnings.map((w) => w.row)).toEqual([3, 3, 3, 4, 4, 4, 4]);
  });

  it('round-trips the new fields: sex, minor, absent, holidays, agreement and start date', () => {
    const data = formFor(services, 'comercio', 'supermercado', [2, 1]);
    Object.assign(data.employees[0], { sex: 'F', minor: true });
    Object.assign(data.employees[1], { sex: 'M', absent: true });
    data.collectiveAgreement = true;
    data.holidays = { mode: 'closed', custom: [{ id: 'h1', date: '2027-01-25', name: 'Aniversário de São Paulo' }] };
    data.startDate = '2027-01-04';
    const { data: back, report } = sheets.parseRegistration(bookOf(sheets.registrationModel(data)), services.formDefaults.defaults());
    expect(report.errors).toEqual([]);
    expect(report.warnings).toEqual([]);
    expect(back.employees.map((e) => [e.sex, e.minor, e.absent])).toEqual([['F', true, false], ['M', false, true], ['', false, false]]);
    expect(back.collectiveAgreement).toBe(true);
    expect(back.holidays.mode).toBe('closed');
    expect(back.holidays.custom.map(({ date: d, name }) => [d, name])).toEqual([['2027-01-25', 'Aniversário de São Paulo']]);
    expect(back.startDate).toBe('2027-01-04');
  });

  it('reads columns by header, whatever their order, and reports unknown ones', () => {
    const data = formFor(services, 'comercio', 'farmacia', [1, 1]);
    const book = bookOf(sheets.registrationModel(data));
    // A column of the user's own inserted between Name and Role, and Salary moved to the front.
    book[t.sheets.employees] = book[t.sheets.employees].map((row, i) => {
      const [name, role, hours, salary, ...rest] = row;
      return [salary, name, i === 0 ? 'Observações' : 'qualquer coisa', role, hours, ...rest];
    });
    book[t.sheets.employees][0][0] = 'SALARIO MENSAL';
    book[t.sheets.employees][1][0] = 'R$ 1.621,50';
    const { data: back, report } = sheets.parseRegistration(book, services.formDefaults.defaults());
    expect(report.errors).toEqual([]);
    expect(report.warnings).toEqual([{ sheet: t.sheets.employees, row: 1, message: expect.stringMatching(/Observações.*não reconhecida/) }]);
    expect(back.employees.map((e) => e.name)).toEqual(data.employees.map((e) => e.name));
    expect(back.employees[0].salary).toBe(1621.5);
    expect(back.roles.find((r) => r.id === back.employees[1].roleId).name).toBe(data.roles[1].name);
  });

  it('warns about what it changed instead of ignoring it silently', () => {
    const data = formFor(services, 'comercio', 'supermercado', []);
    const book = bookOf(sheets.registrationModel(data, { template: true }));
    const rows = book[t.sheets.employees];
    const role = data.roles[0].name;
    const off = (d) => Array.from({ length: 7 }, (_, k) => (k === d ? 'Sim' : 'Não'));
    rows.push(['Ana', role, 60, '20000000', '', 'Quarta-feira', ...off(2)]);
    rows.push(['ana ', role, new Date(Date.UTC(2027, 0, 25)), '2.500']);
    rows.push(['Bia', role, '1e5', null, '', '', ...off(-1), 'X', 'talvez']);
    for (let i = 0; i < 502; i += 1) rows.push([`Pessoa ${i}`, role]);
    const { data: back, report } = sheets.parseRegistration(book, data);
    const legal = services.limits.resolve().legalWeeklyMinutes / 60;
    const messages = report.warnings.map((w) => w.message).join('\n');
    expect(back.employees).toHaveLength(500);
    expect(messages).toMatch(/505 funcionários; importamos os 500 primeiros e deixamos de fora 5/);
    expect(messages).toMatch(new RegExp(`60 h acima do limite legal de ${legal} h`));
    expect(back.employees[0].weeklyHours).toBe(legal);
    expect(messages).toMatch(/salário de Ana acima de R\$ 10 milhões/);
    expect(back.employees[0].salary).toBe(1e7);
    expect(messages).toMatch(/folga fixa de Ana \(quarta-feira\) cai num dia em que não pode trabalhar/);
    expect(back.employees[0].fixedRestDay).toBe(-1);
    expect(messages).toMatch(/“ana” já aparece na linha 2/);
    expect(messages).toMatch(/jornada “25\/01\/2027” inválida/);
    expect(back.employees[1].salary).toBe(2500);
    expect(messages).toMatch(/jornada “1e5” inválida/);
    expect(messages).toMatch(/sexo “X” não reconhecido/);
    expect(messages).toMatch(/“talvez” não é Sim ou Não em Menor de 18/);
  });

  it('gives new roles fresh ids, so a second import never reuses one', () => {
    const base = services.formDefaults.applyActivity(services.formDefaults.defaults(), 'alimentacao', 'restaurante');
    const importWith = (current, roleName) => {
      const book = bookOf(sheets.registrationModel(current, { template: true }));
      book[t.sheets.employees].push(['Ana', roleName], ['Bia', current.roles[0].name]);
      return sheets.parseRegistration(book, current).data;
    };
    const first = importWith(base, 'Recepcionista');
    const second = importWith(first, 'Manobrista');
    const ids = second.roles.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(second.roles.map((r) => r.name)).toEqual(expect.arrayContaining(['Recepcionista', 'Manobrista']));
    expect(second.roles.find((r) => r.name === 'Recepcionista').id).toBe(first.roles.find((r) => r.name === 'Recepcionista').id);
    expect(second.employees.every((e) => second.roles.some((r) => r.id === e.roleId))).toBe(true);
  });

  it('uses the weekly limit in force as the ceiling of the template', () => {
    const data = formFor(services, 'comercio', 'farmacia', [1]);
    const hours = sheets.registrationModel(data).sheets[1].columns[2];
    expect(hours.validation.max).toBe(services.limits.resolve().legalWeeklyMinutes / 60);
    const later = servicesOn('2028-01-10');
    expect(later.spreadsheets.registrationModel(data).sheets[1].columns[2].validation.max).toBe(later.limits.resolve().legalWeeklyMinutes / 60);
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
    Object.assign(data.employees[1], { sex: 'F', absent: true });
    data.holidays = { mode: 'open', custom: [{ id: 'h', date: '2027-07-09', name: 'Revolução Constitucionalista' }] };
    data.collectiveAgreement = true;
    const blob = await writeXlsx(sheets.registrationModel(data));
    const book = await readXlsx(await blob.arrayBuffer());
    expect(Object.keys(book)).toEqual([t.sheets.instructions, t.sheets.employees, t.sheets.roles, t.sheets.bands, t.sheets.hours, t.sheets.holidays, t.sheets.company]);
    const { data: back, report } = sheets.parseRegistration(book, services.formDefaults.defaults());
    expect(report.errors).toEqual([]);
    expect(back.employees.map((e) => e.name)).toEqual(data.employees.map((e) => e.name));
    expect(back.activityId).toBe('farmacia');
    expect(back.employees[1]).toMatchObject({ sex: 'F', absent: true });
    expect(back.holidays).toMatchObject({ mode: 'open', custom: [{ date: '2027-07-09', name: 'Revolução Constitucionalista' }] });
    expect(back.collectiveAgreement).toBe(true);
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
