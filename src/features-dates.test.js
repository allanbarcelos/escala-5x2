import { describe, expect, it } from 'vitest';
import { cellOn, cyclePosition, dateOf, employeeMonth, employeeMonthText, holidaysIn, monthGrid, monthOptions } from './lib/scheduleDates.js';
import { formatClock } from './lib/time.js';

// A 2-week cycle starting on Monday 2026-12-14: week 0 works Monday, week 1 rests Monday.
const work = { type: 'work', start: 480, end: 1008, work: 528, overtime: 0, night: 0 };
const rest = { type: 'rest' };
const week = (monday) => [monday, rest, rest, rest, rest, rest, rest];
const result = {
  startDate: '2026-12-14',
  schedule: { weeks: 2, employees: [{ employee: { id: 'e1', name: 'Ana' }, weeks: [week(work), week(rest)] }] },
};

describe('schedule dates', () => {
  it('maps cycle positions to dates across repetitions', () => {
    expect(dateOf('2026-12-14', 2, 0)).toBe('2026-12-14');
    expect(dateOf('2026-12-14', 2, { repetition: 1, week: 1, day: 6 })).toBe('2027-01-10');
    expect(dateOf('2026-12-14', 2, { week: 0, day: 3 })).toBe('2026-12-17');
  });

  it('finds the cycle position of a date, also before the start', () => {
    expect(cyclePosition('2026-12-14', 2, '2026-12-28')).toEqual({ repetition: 1, week: 0, day: 0 });
    expect(cyclePosition('2026-12-14', 2, '2027-01-10')).toEqual({ repetition: 1, week: 1, day: 6 });
    expect(cyclePosition('2026-12-14', 2, '2026-12-13')).toEqual({ repetition: -1, week: 1, day: 6 });
  });

  it('reads the cell of a date through month and year boundaries', () => {
    expect(cellOn(result, 'e1', '2026-12-14').cell.type).toBe('work');
    expect(cellOn(result, 'e1', '2026-12-21').cell.type).toBe('rest');
    expect(cellOn(result, 'e1', '2026-12-28').cell.type).toBe('work');
    expect(cellOn(result, 'e1', '2027-01-04').cell.type).toBe('rest');
    expect(cellOn(result, 'e1', '2027-01-11').cell.type).toBe('work');
    expect(cellOn(result, 'nobody', '2027-01-11')).toBeNull();
  });

  it('builds a Monday-to-Sunday month grid', () => {
    const grid = monthGrid(2027, 2);
    expect(grid[0][0]).toEqual({ date: '2027-02-01', inMonth: true });
    expect(grid).toHaveLength(4);
    const march = monthGrid(2026, 3);
    expect(march[0][0]).toEqual({ date: '2026-02-23', inMonth: false });
    expect(march.at(-1)[6].date).toBe('2026-04-05');
    expect(march.flat().filter((d) => d.inMonth)).toHaveLength(31);
  });

  it('lists the months from the start, crossing the year', () => {
    const options = monthOptions('2026-12-14', 3);
    expect(options.map((o) => o.value)).toEqual(['2026-12', '2027-01', '2027-02']);
    expect(options[1].label).toBe('janeiro de 2027');
  });

  it('uses the engine holidays and falls back to the national calendar', () => {
    const fallback = holidaysIn(result, { holidays: { custom: [{ date: '2027-01-20', name: 'São Sebastião' }] } }, '2026-12-01', '2027-01-31');
    expect(fallback.get('2026-12-25').name).toBe('Natal');
    expect(fallback.get('2027-01-01').national).toBe(true);
    expect(fallback.get('2027-01-20')).toMatchObject({ name: 'São Sebastião', national: false });
    const engine = holidaysIn({ ...result, holidays: [{ date: '2026-12-25', name: 'Natal (engine)', national: true }] }, null, '2026-12-01', '2026-12-31');
    expect(engine.get('2026-12-25').name).toBe('Natal (engine)');
  });

  it('lists one employee month with holidays and as text', () => {
    const rows = employeeMonth(result, null, 'e1', 2026, 12);
    expect(rows).toHaveLength(31);
    const christmas = rows.find((r) => r.date === '2026-12-25');
    expect(christmas).toMatchObject({ weekday: 4, holiday: { name: 'Natal' } });
    expect(rows.find((r) => r.date === '2026-12-28').cell.type).toBe('work');
    const text = employeeMonthText({ name: 'Ana', year: 2026, month: 12, rows, formatClock });
    expect(text).toContain('Escala de Ana – dezembro de 2026');
    expect(text).toContain('seg 28/12: 08:00–16:48');
    expect(text).toContain('sex 25/12: Folga (feriado: Natal)');
  });
});
