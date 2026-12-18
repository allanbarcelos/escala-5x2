import { describe, expect, it } from 'vitest';
import { errorsOf, formFor, servicesOn } from './helpers.js';

describe('schedules for the activities in the database', () => {
  it('never breaks the law, whatever the team size, on every stage of the amendment', () => {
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
            }
          }
        }
      }
    }
  });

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
    const result = services.calculator.calculate(formFor(services, 'servicos', 'escritorio', [1]));
    // 08:00–18:00 with 8h24 + 1 h break: 36 minutes a day, 5 days a week.
    const person = result.summary.people[0];
    expect(person.monthlyOvertimeMinutes).toBeCloseTo(36 * 5 * (365.25 / 12 / 7), 5);
    expect(person.monthlyOvertimeCost).toBeCloseTo((person.monthlyOvertimeMinutes / 60) * (2500 / 210) * 1.5, 5);
  });

  it('reports a role nobody covers', () => {
    const services = servicesOn();
    const result = services.calculator.calculate(formFor(services, 'comercio', 'farmacia', [0, 2]));
    expect(result.issues.some((i) => i.code === 'noEmployees')).toBe(true);
  });
});
