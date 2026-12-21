import { describe, expect, it } from 'vitest';
import { formFor, servicesOn } from './helpers.js';

const services = servicesOn();
const restore = (stored) => services.formState.restore(stored);

describe('restoring the stored form', () => {
  it('falls back to the defaults on anything that is not a form', () => {
    for (const stored of [null, undefined, 'texto', 42, [], true]) expect(restore(stored)).toEqual(services.formDefaults.defaults());
  });

  it('has defaults for every new field', () => {
    const defaults = services.formDefaults.defaults();
    expect(defaults).toMatchObject({ collectiveAgreement: false, holidays: { mode: 'closed', custom: [] }, startDate: null, chargesRate: null, benefitsPerHire: null, admissionCost: null, overrides: {} });
    expect(services.formDefaults.newEmployee(defaults)).toMatchObject({ sex: '', minor: false, absent: false });
    expect(restore({})).toEqual(defaults);
  });

  it('accepts only real booleans: the text "false" stays false', () => {
    const restored = restore({
      days: [{ open: 'false' }, { open: false }, { open: 'true' }, { open: true }, { open: 1 }, { open: 0 }, { open: null }],
      collectiveAgreement: 'false',
      employees: [{ id: 'e1', minor: 'false', absent: 'true', unavailableDays: ['true', true, 1, false] }],
    });
    const defaults = services.formDefaults.defaults().days;
    // Invalid values keep the default of the day, never become true by accident.
    expect(restored.days.map((d) => d.open)).toEqual([defaults[0].open, false, defaults[2].open, true, defaults[4].open, defaults[5].open, defaults[6].open]);
    expect(restored.collectiveAgreement).toBe(false);
    expect(restored.employees[0]).toMatchObject({ minor: false, absent: false, unavailableDays: [false, true, false, false, false, false, false] });
  });

  it('keeps valid new fields and fixes broken ones', () => {
    const good = restore({
      collectiveAgreement: true,
      holidays: { mode: 'open', custom: [{ id: 'h1', date: '2027-01-25', name: 'Aniversário da cidade' }] },
      startDate: '2027-01-04',
      chargesRate: 0.8,
      benefitsPerHire: 900,
      admissionCost: 2500,
      employees: [{ id: 'e1', sex: 'F', minor: true, absent: true }],
    });
    expect(good).toMatchObject({ collectiveAgreement: true, startDate: '2027-01-04', chargesRate: 0.8, benefitsPerHire: 900, admissionCost: 2500 });
    expect(good.holidays).toEqual({ mode: 'open', custom: [{ id: 'h1', date: '2027-01-25', name: 'Aniversário da cidade' }] });
    expect(good.employees[0]).toMatchObject({ sex: 'F', minor: true, absent: true });

    const bad = restore({
      holidays: { mode: 'sometimes', custom: [{ date: '2027-02-30', name: 'x' }, { date: '2027-03-01', name: 'y'.repeat(200) }, 'z', ...Array.from({ length: 40 }, () => ({ date: '2027-04-01' }))] },
      startDate: '2027-01-07',
      chargesRate: 99,
      benefitsPerHire: -5,
      admissionCost: 'abc',
      overtimeIndirectRate: '',
      employees: [{ id: 'e1', sex: 'X', weeklyHours: '', salary: 'muito' }],
    });
    expect(bad.holidays.mode).toBe('closed');
    expect(bad.holidays.custom).toHaveLength(30);
    expect(bad.holidays.custom[0].date).toBe('2027-03-01');
    expect(bad.holidays.custom[0].name).toHaveLength(60);
    expect(new Set(bad.holidays.custom.map((h) => h.id)).size).toBe(30);
    // A Thursday moves back to the Monday of its week.
    expect(bad.startDate).toBe('2027-01-04');
    expect(bad).toMatchObject({ chargesRate: 3, benefitsPerHire: 0, admissionCost: null, overtimeIndirectRate: null });
    expect(bad.employees[0]).toMatchObject({ sex: '', salary: 0, weeklyHours: services.formDefaults.defaultWeeklyHours(bad) });
    expect(restore({ startDate: '2027-13-01' }).startDate).toBeNull();
  });

  it('gives duplicated role and employee ids a new id, keeping the first', () => {
    const restored = restore({
      roles: [{ id: 'r1', name: 'Caixa' }, { id: 'r1', name: 'Repositor' }, { id: 'r2', name: 'Gerente', bands: [{ id: 'b', from: '11:00', to: '14:00' }, { id: 'b', from: '18:00', to: '20:00' }] }],
      employees: [{ id: 'e1', name: 'Ana', roleId: 'r1' }, { id: 'e1', name: 'Bia', roleId: 'r2' }, { id: 'e2', name: 'Caio' }],
    });
    const roleIds = restored.roles.map((r) => r.id);
    expect(new Set(roleIds).size).toBe(3);
    expect(roleIds[0]).toBe('r1');
    expect(roleIds[1]).toMatch(/^role-/);
    expect(new Set(restored.roles[2].bands.map((b) => b.id)).size).toBe(2);
    const employeeIds = restored.employees.map((e) => e.id);
    expect(new Set(employeeIds).size).toBe(3);
    expect(employeeIds[0]).toBe('e1');
    expect(restored.employees[1].name).toBe('Bia');
    expect(restored.employees[1].roleId).toBe('r2');
  });

  it('drops overrides of unknown employees, bad keys and bad values', () => {
    const restored = restore({
      employees: [{ id: 'e1' }, { id: 'e2' }],
      overrides: { e1: { '0-6': 'rest', '12-0': 'work', '1-7': 'rest', 'a-1': 'work', '2-2': 'off' }, e2: { x: 'rest' }, ghost: { '0-0': 'rest' } },
    });
    expect(restored.overrides).toEqual({ e1: { '0-6': 'rest', '12-0': 'work' } });
    expect(restore({ overrides: [1, 2] }).overrides).toEqual({});
  });

  it('survives corrupt data in every field', () => {
    const restored = restore({
      sectorId: 5,
      days: 'nope',
      roles: [null, 3, { id: 7 }, { id: 'r1', name: { a: 1 }, minStaff: 'muitos', bands: 'x' }],
      employees: [null, { id: 'e1', unavailableDays: [true, true, true, true, true, true, true], fixedRestDay: 'x', shiftPreference: 3 }],
      holidays: 'x',
      overrides: null,
    });
    expect(restored.days).toEqual(services.formDefaults.defaults().days);
    expect(restored.roles).toEqual([{ id: 'r1', name: '[object Object]', minStaff: 1, bands: [] }]);
    expect(restored.employees[0]).toMatchObject({ fixedRestDay: -1, shiftPreference: 'any', unavailableDays: Array(7).fill(false) });
    expect(restored.holidays).toEqual({ mode: 'closed', custom: [] });
  });
});

describe('picking an activity', () => {
  it('sets the holiday mode from Sunday opening and gives roles fresh ids', () => {
    const open = services.formDefaults.applyActivity(services.formDefaults.defaults(), 'comercio', 'supermercado');
    expect(open.days[6].open).toBe(true);
    expect(open.holidays.mode).toBe('open');
    const office = services.sectors.sectors().flatMap((s) => s.activities.map((a) => [s.id, a.id]))
      .map(([s, a]) => services.formDefaults.applyActivity(services.formDefaults.defaults(), s, a))
      .find((d) => !d.days[6].open);
    expect(office.holidays.mode).toBe('closed');
    const again = services.formDefaults.applyActivity(open, 'comercio', 'supermercado');
    const ids = [...open.roles, ...again.roles].map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('keeps custom holidays and moves employees to the matching role', () => {
    const data = formFor(services, 'comercio', 'farmacia', [1, 1]);
    data.holidays = { mode: 'closed', custom: [{ id: 'h', date: '2027-01-25', name: 'Cidade' }] };
    const moved = services.formDefaults.applyActivity(data, 'comercio', 'supermercado');
    expect(moved.holidays.custom).toHaveLength(1);
    expect(moved.employees.every((e) => moved.roles.some((r) => r.id === e.roleId))).toBe(true);
  });
});
