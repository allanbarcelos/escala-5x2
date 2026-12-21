import { describe, expect, it } from 'vitest';
import { errorsOf, formFor, servicesOn } from './helpers.js';

// The office open 08:00–18:00: one person (8h24 + 1 h break) leaves 36 minutes a day. No
// employer charges, so the figures stay easy to follow.
const OFFICE_10H = {
  days: [0, 1, 2, 3, 4, 5, 6].map((d) => ({ open: d < 5, from: '08:00', to: '18:00' })),
  chargesRate: 0,
};

describe('schedules for the activities in the database', () => {
  it('never breaks the law, whatever the team size, and the suggested team covers every hour', () => {
    for (const date of ['2026-12-10', '2026-12-17', '2027-12-20']) {
      const services = servicesOn(date);
      for (const sector of services.sectors.sectors()) {
        for (const activity of sector.activities) {
          for (const regime of services.sectors.regimesFor(sector.id, activity.id)) {
            const empty = formFor(services, sector.id, activity.id, [], { regime: regime.id });
            const advice = services.calculator.calculate(empty).staffing;
            for (const delta of [-1, 0, 2]) {
              const data = formFor(services, sector.id, activity.id, advice.map((a) => Math.max(0, a.minimumTeam + delta)), { regime: regime.id });
              const result = services.calculator.calculate(data, { withAdvice: false });
              expect(errorsOf(result), `${date} ${activity.id} ${regime.id} ${delta}`).toEqual([]);
              // The suggested minimum team covers every hour.
              if (delta >= 0) expect(result.summary.monthlyUncoveredMinutes, `${date} ${activity.id} ${regime.id} ${delta} uncovered`).toBe(0);
            }
          }
        }
      }
    }
    // Every activity × regime × stage: slow on CI machines, so it has its own time limit.
  }, 60000);

  it('a supermarket with the suggested team needs no overtime and covers every hour', () => {
    const services = servicesOn();
    const advice = services.calculator.calculate(formFor(services, 'comercio', 'supermercado', [])).staffing;
    const data = formFor(services, 'comercio', 'supermercado', advice.map((a) => a.minimumTeam));
    const result = services.calculator.calculate(data);
    expect(result.summary.monthlyOvertimeMinutes).toBe(0);
    expect(result.summary.monthlyUncoveredMinutes).toBe(0);
    expect(result.staffing.every((s) => s.hires === 0)).toBe(true);
  });

  it('a 3-week cycle in commerce gives everyone a Sunday off', () => {
    const services = servicesOn();
    const result = services.calculator.calculate(formFor(services, 'comercio', 'supermercado', [6, 3]));
    expect(result.schedule.weeks).toBe(3);
    for (const { weeks } of result.schedule.employees) expect(weeks.some((w) => w[6].type !== 'work')).toBe(true);
  });

  it('a one-person store open 9 hours fits the day without overtime but misses Saturday', () => {
    const services = servicesOn();
    const result = services.calculator.calculate(formFor(services, 'comercio', 'loja-rua', [1]));
    expect(result.summary.monthlyOvertimeMinutes).toBe(0);
    expect(result.summary.monthlyUncoveredMinutes).toBeGreaterThan(0);
    expect(result.staffing[0]).toMatchObject({ hires: 1, minimumTeam: 2 });
  });

  it('12x36 on a 24-hour post needs 4 people and alternates days', () => {
    const services = servicesOn();
    const result = services.calculator.calculate(formFor(services, 'seguranca', 'vigilancia', [4], { regime: '12x36' }));
    expect(result.summary.monthlyUncoveredMinutes).toBe(0);
    const [first] = result.schedule.employees;
    const days = first.weeks.flat().map((c) => c.type === 'work');
    days.forEach((works, i) => expect(works).toBe(i % 2 === 0));
    // 42-hour average: nothing above the limit in the first stage...
    expect(result.summary.monthlyOvertimeMinutes).toBe(0);
    // ...2 hours a week above it at 40 hours.
    const later = servicesOn('2027-12-20');
    const at40 = later.calculator.calculate(formFor(later, 'seguranca', 'vigilancia', [4], { regime: '12x36' }));
    expect(at40.summary.people[0].monthlyExcessMinutes).toBeCloseTo(120 * (365.25 / 12 / 7), 0);
  });

  it('estimates overtime cost from salary, divisor and the 50% premium', () => {
    const services = servicesOn();
    const result = services.calculator.calculate(formFor(services, 'servicos', 'escritorio', [1], OFFICE_10H));
    // 08:00–18:00 with 8h24 + 1 h break: 36 minutes a day, 5 days a week.
    const person = result.summary.people[0];
    expect(person.monthlyOvertimeMinutes).toBeCloseTo(36 * 5 * (365.25 / 12 / 7), 5);
    expect(person.monthlyOvertimeCost).toBeCloseTo((person.monthlyOvertimeMinutes / 60) * (2500 / 210) * 1.5, 5);
  });

  it('prices overtime at the minimum wage when no salary is given', () => {
    const services = servicesOn();
    const data = formFor(services, 'servicos', 'escritorio', [1], OFFICE_10H);
    data.employees = data.employees.map((e) => ({ ...e, salary: 0 }));
    const result = services.calculator.calculate(data);
    const person = result.summary.people[0];
    expect(result.limits.minimumWage).toBe(1621);
    expect(person.monthlyOvertimeCost).toBeCloseTo((person.monthlyOvertimeMinutes / 60) * (1621 / 210) * 1.5, 5);
    expect(result.summary.minimumWageCount).toBe(1);
    // New hires earn the minimum wage too.
    expect(result.staffing[0]).toMatchObject({ hireSalary: 1621, hireSalarySource: 'minimumWage' });
  });

  it('one office worker: a little overtime is cheaper than a second salary', () => {
    const services = servicesOn();
    const advice = services.calculator.calculate(formFor(services, 'servicos', 'escritorio', [1], OFFICE_10H)).staffing[0];
    expect(advice.requiredHires).toBe(0);
    expect(advice.hires).toBe(1);
    expect(advice.decision).toBe('overtime');
    expect(advice.best.hires).toBe(0);
    const [keep, hire] = advice.options;
    // A hire costs the salary plus the employer charges (no charges here).
    expect(hire.total).toBeCloseTo(2500, 5);
    // Overtime with its reflex on the paid rest, plus the default 20% indirect cost.
    expect(keep.total).toBeCloseTo(keep.payCost + keep.overtimeCost * 0.2, 5);
    expect(keep.payCost).toBeGreaterThan(keep.overtimeCost);
    expect(keep.total).toBeLessThan(hire.total);
  });

  it('the indirect cost of overtime can tip the decision towards hiring', () => {
    const services = servicesOn();
    const data = formFor(services, 'servicos', 'escritorio', [1], { ...OFFICE_10H, overtimeIndirectRate: 0 });
    const plain = services.calculator.calculate(data).staffing[0];
    expect(plain.best.indirectCost).toBe(0);
    const keep = plain.options[0];
    // Overtime plus an indirect cost large enough to pass one salary.
    const rate = (2500 - keep.payCost) / keep.overtimeCost + 0.01;
    const heavy = services.calculator.calculate({ ...data, overtimeIndirectRate: rate }).staffing[0];
    expect(heavy.decision).toBe('hire');
  });

  it('a store open longer than one person can cover makes a hire unavoidable', () => {
    const services = servicesOn();
    const result = services.calculator.calculate(formFor(services, 'comercio', 'loja-rua', [1]));
    const advice = result.staffing[0];
    expect(advice.requiredHires).toBe(1);
    expect(advice.options.every((o) => o.hires >= 1 && o.uncoveredMinutes < 1)).toBe(true);
  });

  it('a team that covers everything without overtime has nothing to decide', () => {
    const services = servicesOn();
    const advice = services.calculator.calculate(formFor(services, 'comercio', 'loja-rua', [2])).staffing[0];
    expect(advice).toMatchObject({ requiredHires: 0, hires: 0, decision: 'none', options: [] });
  });

  it('reports a role nobody covers', () => {
    const services = servicesOn();
    const result = services.calculator.calculate(formFor(services, 'comercio', 'farmacia', [0, 2]));
    expect(result.issues.some((i) => i.code === 'noEmployees')).toBe(true);
  });
});
