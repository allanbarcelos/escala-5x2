import { describe, expect, it } from 'vitest';
import { nightOf } from '../../lib/time.js';
import { ISSUE_CODES } from '../issueCodes.js';
import { errorsOf, formFor, servicesOn } from './helpers.js';

const WEEKS_PER_MONTH = 365.25 / 12 / 7;
const codesOf = (result) => new Set(result.issues.map((i) => i.code));
const openDays = (hours) => hours.map((h) => (h ? { open: true, from: h[0], to: h[1] } : { open: false, from: '08:00', to: '18:00' }));

// Cases found in the December 2026 review, each one a schedule that used to break a rule.
describe('rest between shifts', () => {
  it('keeps the weekly rest of 24 + 11 hours around every rest day', () => {
    const services = servicesOn();
    for (const [sector, activity, regime] of [['saude', 'hospital', '5x2'], ['industria', 'industria-continua', '5x2'], ['hotelaria', 'hotel', '5x2']]) {
      const empty = formFor(services, sector, activity, [], { regime });
      const team = services.calculator.calculate(empty).staffing.map((s) => s.minimumTeam);
      const result = services.calculator.calculate(formFor(services, sector, activity, team, { regime }), { withAdvice: false });
      expect(errorsOf(result), activity).toEqual([]);
      // Measured independently: every gap with a rest day in between is at least 35 hours.
      for (const { weeks } of result.schedule.employees) {
        const shifts = weeks.flatMap((week, w) => week.map((c, d) => (c.type === 'work' ? { index: w * 7 + d, start: (w * 7 + d) * 1440 + c.start, end: (w * 7 + d) * 1440 + c.end } : null))).filter(Boolean);
        shifts.forEach((s, i) => {
          const next = shifts[i + 1];
          if (next && next.index - s.index >= 2) expect(next.start - s.end).toBeGreaterThanOrEqual(35 * 60);
        });
      }
    }
  });

  it('never has anyone work more than 6 days in a row', () => {
    const services = servicesOn();
    for (const [sector, activity] of [['saude', 'hospital'], ['hotelaria', 'hotel'], ['comercio', 'supermercado']]) {
      const empty = formFor(services, sector, activity, [], { regime: '5x2' });
      const team = services.calculator.calculate(empty).staffing.map((s) => s.minimumTeam + 1);
      const result = services.calculator.calculate(formFor(services, sector, activity, team, { regime: '5x2' }), { withAdvice: false });
      for (const { weeks } of result.schedule.employees) {
        const flat = [...weeks.flat(), ...weeks.flat()].map((c) => c.type === 'work');
        let run = 0;
        for (const works of flat) {
          run = works ? run + 1 : 0;
          expect(run).toBeLessThanOrEqual(6);
        }
      }
    }
  });

  it('closes the cycle both ways when the hours change a lot from day to day', () => {
    const services = servicesOn();
    const days = openDays([['06:00', '14:00'], ['14:00', '24:00'], ['06:00', '16:00'], ['08:00', '24:00'], ['08:00', '16:00'], ['14:00', '22:00'], ['07:00', '23:00']]);
    const base = formFor(services, 'servicos', 'escritorio', [], { days });
    const [advice] = services.calculator.calculate(base).staffing;
    expect(advice.reachable).toBe(true);
    const result = services.calculator.calculate(formFor(services, 'servicos', 'escritorio', [advice.minimumTeam], { days }));
    expect(result.summary.monthlyUncoveredMinutes).toBe(0);
    expect(errorsOf(result)).toEqual([]);
  });
});

describe('breaks and the working day', () => {
  it('recomputes the break when overtime makes the day longer', () => {
    const services = servicesOn();
    const days = openDays([['08:00', '18:00'], ['08:00', '18:00'], ['08:00', '18:00'], ['08:00', '18:00'], ['08:00', '18:00'], null, null]);
    const data = formFor(services, 'servicos', 'escritorio', [1], { days });
    data.employees[0].weeklyHours = 26;
    const result = services.calculator.calculate(data, { withAdvice: false });
    const limits = result.limits;
    for (const cell of result.schedule.employees[0].weeks.flat().filter((c) => c.type === 'work')) {
      expect(cell.breakMinutes).toBeGreaterThanOrEqual(services.limits.breakFor(limits, cell.work));
    }
    expect(errorsOf(result)).toEqual([]);
  });

  it('a revezamento shift stretched past 6 hours gets the hour of break', () => {
    const services = servicesOn();
    const limits = services.limits.resolve({ regimeId: 'revezamento' });
    expect(services.limits.breakFor(limits, 360)).toBe(15);
    expect(services.limits.breakFor(limits, 420)).toBe(60);
    // The 15 minutes are inside the 6 hours; a 7-hour day adds the rest of the hour.
    expect(services.limits.spanFor(limits, 420)).toBe(420 + 45);
  });

  it('never goes beyond 10 hours of work in a day', () => {
    const services = servicesOn();
    const result = services.calculator.calculate(formFor(services, 'comercio', 'loja-rua', [1]), { withAdvice: false });
    for (const cell of result.schedule.employees[0].weeks.flat()) if (cell.type === 'work') expect(cell.work).toBeLessThanOrEqual(600);
  });
});

describe('night work', () => {
  it('counts the reduced night hour and the night carried past 5 a.m.', () => {
    const services = servicesOn();
    const night = services.limits.resolve().night;
    // 22:00–05:00: 7 clock hours count as 8.
    expect(nightOf(22 * 60, 29 * 60, night)).toMatchObject({ clock: 420, legal: 480, bonus: 60 });
    // 19:00–07:00 covers the whole night and goes on: the 2 hours after 5:00 are night too.
    expect(nightOf(19 * 60, 31 * 60, night).clock).toBe(540);
    // 13:00–22:00 does not cover the whole night: nothing extra.
    expect(nightOf(13 * 60, 23 * 60, night).clock).toBe(60);
  });

  it('pays the night premium and the reduced hour as structural overtime in 5x2', () => {
    const services = servicesOn();
    const result = services.calculator.calculate(formFor(services, 'seguranca', 'portaria', [6], { regime: '5x2' }));
    expect(result.summary.monthlyStructuralOvertimeMinutes).toBeGreaterThan(0);
    expect(result.summary.monthlyNightPremiumCost).toBeGreaterThan(0);
    // Hiring does not remove it: the advisor does not suggest anyone for it.
    expect(result.staffing[0].hires).toBe(0);
    expect(errorsOf(result)).toEqual([]);
  });

  it('uses the farm night hours, 25% and no reduced hour, in farm work', () => {
    const services = servicesOn();
    const result = services.calculator.calculate(formFor(services, 'rural', 'pecuaria-leite', [3]), { withAdvice: false });
    expect(result.limits.night).toMatchObject({ startMinute: 20 * 60, endMinute: 4 * 60, premium: 0.25, reducedHourMinutes: null });
    // Milking from 04:00: nothing falls in the 20h–4h night.
    expect(result.summary.monthlyNightMinutes).toBe(0);
  });
});

describe('contracts and people', () => {
  it('values the hour of a part-time contract by its own divisor', () => {
    const services = servicesOn();
    const data = formFor(services, 'servicos', 'escritorio', [1]);
    data.employees[0] = { ...data.employees[0], weeklyHours: 20, salary: 1000 };
    const result = services.calculator.calculate(data);
    // 1000 / (20 × 5) = 10 per hour, not 1000 / 210.
    expect(result.summary.people[0].hourlyRate).toBeCloseTo(10, 5);
    // A full-time hire earns the same per hour, never less than the minimum wage.
    expect(result.staffing[0].hireSalary).toBeCloseTo(Math.max(1621, 1000 * (42 / 20)), 5);
  });

  it('gives no overtime to part-time contracts above 26 hours nor to minors', () => {
    const services = servicesOn();
    const days = openDays([['08:00', '18:00'], ['08:00', '18:00'], ['08:00', '18:00'], ['08:00', '18:00'], ['08:00', '18:00'], null, null]);
    const data = formFor(services, 'servicos', 'escritorio', [2], { days });
    data.employees[0].weeklyHours = 30;
    data.employees[1].minor = true;
    const result = services.calculator.calculate(data, { withAdvice: false });
    for (const { weeks } of result.schedule.employees) for (const c of weeks.flat()) if (c.type === 'work') expect(c.overtime).toBe(0);
    expect(errorsOf(result)).toEqual([]);
  });

  it('keeps minors out of night turns', () => {
    const services = servicesOn();
    const data = formFor(services, 'seguranca', 'portaria', [7], { regime: '5x2' });
    data.employees[6].minor = true;
    const result = services.calculator.calculate(data, { withAdvice: false });
    const minor = result.schedule.employees.find((e) => e.employee.id === data.employees[6].id);
    for (const c of minor.weeks.flat()) if (c.type === 'work') expect(c.night).toBe(0);
    expect(codesOf(result).has('minorNight')).toBe(false);
  });

  it('gives women a Sunday off every other week', () => {
    const services = servicesOn();
    const data = formFor(services, 'comercio', 'supermercado', [7, 3]);
    data.employees = data.employees.map((e, i) => ({ ...e, sex: i % 2 ? 'F' : 'M' }));
    const result = services.calculator.calculate(data, { withAdvice: false });
    // Commerce rotates Sundays every 3 weeks; with women the cycle doubles to 6.
    expect(result.schedule.weeks).toBe(6);
    for (const { employee, weeks } of result.schedule.employees.filter((e) => e.employee.sex === 'F')) {
      const sundaysOff = weeks.map((w) => w[6].type !== 'work');
      sundaysOff.forEach((off, w) => expect(off || sundaysOff[(w + 1) % weeks.length], employee.name).toBe(true));
    }
    expect(errorsOf(result)).toEqual([]);
  });

  it('leaves absent people out and counts the hole they leave', () => {
    const services = servicesOn();
    const data = formFor(services, 'comercio', 'loja-rua', [2]);
    const all = services.calculator.calculate(data);
    data.employees[1].absent = true;
    const away = services.calculator.calculate(data);
    const row = away.schedule.employees.find((e) => e.employee.id === data.employees[1].id);
    expect(row.absent).toBe(true);
    expect(row.weeks.flat().every((c) => c.type === 'absent' || c.type === 'closed')).toBe(true);
    expect(away.summary.people).toHaveLength(1);
    expect(away.staffing[0].current).toBe(1);
    expect(away.summary.coverage).toBeLessThan(all.summary.coverage);
  });

  it('a part-time colleague does not block the full-time ones on the same turn', () => {
    const services = servicesOn('2026-12-19');
    const data = formFor(services, 'comercio', 'loja-shopping', [6]);
    data.employees[0].weeklyHours = 20;
    const result = services.calculator.calculate(data);
    expect(result.summary.monthlyUncoveredMinutes).toBe(0);
    expect(result.staffing[0].decision).not.toBe('unreachable');
  });
});

describe('12x36', () => {
  it('keeps 36 hours of rest when the hours change from day to day', () => {
    const services = servicesOn();
    const days = [0, 1, 2, 3, 4, 5, 6].map((d) => ({ open: true, from: d % 2 ? '06:00' : '10:00', to: d % 2 ? '18:00' : '22:00' }));
    const result = services.calculator.calculate(formFor(services, 'comercio', 'posto', [6], { regime: '12x36', days }));
    expect(codesOf(result).has('alternatingRest')).toBe(false);
    expect(errorsOf(result)).toEqual([]);
  });

  it('two 12-hour shifts overlap on a window under 24 hours, with a note', () => {
    const services = servicesOn();
    const result = services.calculator.calculate(formFor(services, 'comercio', 'posto', [8], { regime: '12x36' }));
    const cells = result.schedule.employees.flatMap((e) => e.weeks.flat()).filter((c) => c.type === 'work');
    for (const c of cells) expect(c.end - c.start).toBe(720);
    expect(codesOf(result).has('shortPost')).toBe(true);
  });

  it('at 40 hours a fifth person relieves the others instead of doubling a shift', () => {
    const services = servicesOn('2027-12-20');
    const four = services.calculator.calculate(formFor(services, 'seguranca', 'portaria', [4], { regime: '12x36' }));
    expect(four.summary.monthlyOvertimeMinutes).toBeGreaterThan(0);
    expect(four.staffing[0]).toMatchObject({ hires: 1, minimumTeam: 5 });
    const five = services.calculator.calculate(formFor(services, 'seguranca', 'portaria', [5], { regime: '12x36' }));
    expect(five.summary.monthlyOvertimeMinutes).toBe(0);
    expect(five.summary.coverage).toBe(1);
    expect(errorsOf(five)).toEqual([]);
    // With a collective agreement the 2 hours a week are compensated, not paid.
    const agreed = services.calculator.calculate(formFor(services, 'seguranca', 'portaria', [4], { regime: '12x36', collectiveAgreement: true }));
    expect(agreed.summary.monthlyOvertimeMinutes).toBe(0);
    expect(agreed.summary.monthlyCompensatedMinutes).toBeCloseTo(4 * 120 * WEEKS_PER_MONTH, 0);
  });

  it('flags a fixed rest day, which 12x36 cannot use', () => {
    const services = servicesOn();
    const data = formFor(services, 'seguranca', 'portaria', [4], { regime: '12x36' });
    data.employees[0].fixedRestDay = 0;
    expect(codesOf(services.calculator.calculate(data, { withAdvice: false })).has('fixedRestIgnored')).toBe(true);
  });
});

describe('costs', () => {
  it('pays holidays worked double when the business opens on holidays', () => {
    const services = servicesOn();
    const open = services.calculator.calculate(formFor(services, 'comercio', 'supermercado', [6, 3], { holidays: { mode: 'open', custom: [] } }));
    expect(open.summary.monthlyHolidayCost).toBeGreaterThan(0);
    const warning = open.issues.find((i) => i.code === 'holidayWork');
    // Commerce without a collective agreement may not open on holidays.
    expect(warning.severity).toBe('warning');
    const closed = services.calculator.calculate(formFor(services, 'comercio', 'supermercado', [6, 3], { holidays: { mode: 'closed', custom: [] } }));
    expect(closed.summary.monthlyHolidayCost).toBe(0);
    expect(codesOf(closed).has('holidayWork')).toBe(false);
  });

  it('adds the reflex on the paid rest to overtime (about one sixth)', () => {
    const services = servicesOn();
    const days = openDays([['08:00', '18:00'], ['08:00', '18:00'], ['08:00', '18:00'], ['08:00', '18:00'], ['08:00', '18:00'], null, null]);
    const result = services.calculator.calculate(formFor(services, 'servicos', 'escritorio', [1], { days }));
    expect(result.summary.dsrRate).toBeGreaterThan(0.15);
    expect(result.summary.dsrRate).toBeLessThan(0.25);
    expect(result.summary.monthlyDsrCost).toBeCloseTo(result.summary.monthlyOvertimeCost * result.summary.dsrRate, 5);
  });

  it('a hire costs salary, charges, benefits and the admission spread over a year', () => {
    const services = servicesOn();
    const days = openDays([['08:00', '18:00'], ['08:00', '18:00'], ['08:00', '18:00'], ['08:00', '18:00'], ['08:00', '18:00'], null, null]);
    const data = formFor(services, 'servicos', 'escritorio', [1], { days, chargesRate: 0.7, benefitsPerHire: 400, admissionCost: 1200 });
    const [advice] = services.calculator.calculate(data).staffing;
    expect(advice.perHire).toBeCloseTo(2500 * 1.7 + 400 + 100, 5);
    const hire = advice.options.find((o) => o.hires === 1);
    expect(hire.total).toBeCloseTo(advice.perHire, 5);
    const keep = advice.options[0];
    expect(keep.total).toBeCloseTo(keep.payCost * 1.7 + keep.indirectCost, 5);
  });
});

describe('manual edits', () => {
  it('a day turned into rest or work is kept, measured and judged by the law', () => {
    const services = servicesOn();
    const data = formFor(services, 'comercio', 'loja-rua', [2]);
    const before = services.calculator.calculate(data, { withAdvice: false });
    const [first] = before.schedule.employees;
    const workDay = first.weeks[0].findIndex((c) => c.type === 'work');
    const restDay = first.weeks[0].findIndex((c) => c.type === 'rest');
    const id = first.employee.id;
    const after = services.calculator.calculate({ ...data, overrides: { [id]: { [`0-${workDay}`]: 'rest' } } }, { withAdvice: false });
    const edited = after.schedule.employees.find((e) => e.employee.id === id);
    expect(edited.weeks[0][workDay]).toMatchObject({ type: 'rest', manual: true });
    expect(after.schedule.roles[0].coverage[0][workDay].manual).toBe(true);
    if (restDay >= 0) {
      const extra = services.calculator.calculate({ ...data, overrides: { [id]: { [`0-${restDay}`]: 'work' } } }, { withAdvice: false });
      expect(extra.schedule.employees.find((e) => e.employee.id === id).weeks[0][restDay]).toMatchObject({ type: 'work', manual: true });
    }
  });
});

// Each check catches a schedule written by hand to break it: the legal check must not rely on
// the builder getting things right.
describe('the legal check catches each rule broken by hand', () => {
  const services = servicesOn();
  const limits = services.limits.resolve();
  const compliance = services.calculator.compliance;
  const rest = { type: 'rest' };
  const work = (start, end, extra = {}) => {
    const minutes = end - start;
    const breakMinutes = extra.breakMinutes ?? services.limits.breakFor(limits, minutes - 60);
    return { type: 'work', start, end, work: minutes - breakMinutes, breakMinutes, overtime: 0, night: 0, nightBonus: 0, ...extra };
  };
  const day = work(8 * 60, 17 * 60 + 24);
  const check = (weeks, employee = {}, extra = {}) => {
    const e = { id: 'e1', name: 'Ana', roleId: 'r1', weeklyHours: 42, unavailableDays: Array(7).fill(false), fixedRestDay: -1, ...employee };
    const schedule = { weeks: weeks.length, employees: [{ employee: e, weeks }], roles: [{ role: { id: 'r1', name: 'Caixa', minStaff: 0 }, coverage: weeks.map(() => Array(7).fill(null)) }] };
    const days = Array.from({ length: 7 }, () => ({ open: true, from: '06:00', to: '23:00' }));
    return new Set(compliance.check({ schedule, limits: { ...limits, ...extra }, sundayWeeks: 4, days, employees: [e] }).map((i) => i.code));
  };

  it('weekly rest of 35 hours', () => {
    // Closes at 22:00 on Monday, rests Tuesday, opens at 07:00 on Wednesday: 33 hours.
    expect(check([[work(13 * 60, 22 * 60), rest, work(7 * 60, 16 * 60), day, day, rest, rest]])).toContain('weeklyRest');
  });

  it('more than six days in a row', () => {
    expect(check([[rest, rest, day, day, day, day, day], [day, day, day, day, day, rest, rest]])).toContain('consecutiveDays');
  });

  it('break too short for the day worked', () => {
    expect(check([[work(8 * 60, 16 * 60, { breakMinutes: 15 }), day, day, day, day, rest, rest]])).toContain('breakShort');
  });

  it('day longer than 10 hours', () => {
    expect(check([[work(7 * 60, 18 * 60 + 30, { overtime: 120 }), day, day, day, day, rest, rest]])).toContain('dailyTotal');
  });

  it('overtime of part-time contracts and minors, and night work of minors', () => {
    const long = work(8 * 60, 16 * 60, { overtime: 60, breakMinutes: 60 });
    // 28 hours a week: part-time above 26 hours may not do overtime at all.
    expect(check([[long, long, long, rest, rest, rest, rest]], { weeklyHours: 28 })).toContain('partTimeOvertime');
    expect(check([[long, day, day, day, day, rest, rest]], { minor: true })).toContain('minorOvertime');
    expect(check([[work(18 * 60, 23 * 60 + 30, { night: 90 }), rest, rest, rest, rest, rest, rest]], { minor: true })).toContain('minorNight');
  });

  it('Sunday every other week for women', () => {
    const weeks = [0, 1, 2, 3].map((w) => (w === 0 ? [day, day, day, day, day, rest, rest] : [rest, day, day, day, day, rest, day]));
    expect(check(weeks, { sex: 'M' })).not.toContain('sunday');
    expect(check(weeks, { sex: 'F' })).toContain('sunday');
  });

  it('36 hours of rest in 12x36', () => {
    const alternating = { ...limits, regime: { ...limits.regime, kind: 'alternating' } };
    const shift = work(7 * 60, 19 * 60, { breakMinutes: 0 });
    expect(check([[shift, shift, rest, shift, rest, shift, rest], [shift, rest, shift, rest, shift, rest, shift]], {}, alternating)).toContain('alternatingRest');
  });

  it('every code has a text', () => {
    const content = services.repositories.content;
    for (const code of ISSUE_CODES) expect(content.issue(code), code).toBeTruthy();
  });
});
