import { describe, expect, it } from 'vitest';
import { demandMinutes, demandOf, hasDemand, levelIntervals, shortfallMinutes } from '../../lib/demand.js';
import { windowOf } from '../../lib/time.js';
import { errorsOf, formFor, servicesOn } from './helpers.js';

const day = windowOf({ open: '08:00', close: '22:00' });
const allDay = windowOf({ open: '07:00', close: '07:00' });

describe('demand of a role over the day', () => {
  it('is the minimum all day without bands', () => {
    expect(demandOf(day, { minStaff: 2 })).toEqual([{ start: 480, end: 1320, staff: 2 }]);
  });

  it('applies a band, the highest where bands overlap, and a band past midnight', () => {
    const role = { minStaff: 2, bands: [{ from: '11:00', to: '14:00', staff: 4 }, { from: '12:00', to: '13:00', staff: 3 }] };
    expect(demandOf(day, role)).toEqual([
      { start: 480, end: 660, staff: 2 },
      { start: 660, end: 840, staff: 4 },
      { start: 840, end: 1320, staff: 2 },
    ]);
    const night = demandOf(allDay, { minStaff: 2, bands: [{ from: '19:00', to: '07:00', staff: 1 }] });
    expect(night).toEqual([{ start: 420, end: 1140, staff: 2 }, { start: 1140, end: 1860, staff: 1 }]);
    expect(demandMinutes(night)).toBe(720 * 2 + 720);
  });

  it('finds the hours of each extra person and what is missing', () => {
    const segments = demandOf(day, { minStaff: 1, bands: [{ from: '11:00', to: '14:00', staff: 2 }] });
    expect(levelIntervals(segments, 1)).toEqual([{ start: 660, end: 840 }]);
    expect(shortfallMinutes(segments, [{ start: 480, end: 1320 }])).toBe(180);
  });

  it('a role with only a band still needs people', () => {
    expect(hasDemand({ minStaff: 0, bands: [{ from: '11:00', to: '14:00', staff: 1 }] })).toBe(true);
    expect(hasDemand({ minStaff: 0, bands: [] })).toBe(false);
  });
});

describe('schedules with bands', () => {
  it('a lunch band adds one turn for the extra person, not a whole layer', () => {
    const services = servicesOn();
    const { placement } = services.builder;
    const segments = demandOf(day, { minStaff: 1, bands: [{ from: '11:30', to: '14:30', staff: 2 }] });
    const need = placement.dayNeed(day, 564, segments);
    expect(need.slots).toBe(2);
    expect(need.required).toBe(3);
  });

  it('a restaurant with a lunch peak covers it and stays legal', () => {
    const services = servicesOn();
    const base = formFor(services, 'alimentacao', 'restaurante', []);
    const roles = base.roles.map((r, i) => (i === 0 ? { ...r, bands: [{ id: 'b', from: '11:30', to: '14:30', staff: r.minStaff + 1 }] } : r));
    const advice = services.calculator.calculate({ ...base, roles }).staffing;
    const data = { ...formFor(services, 'alimentacao', 'restaurante', advice.map((a) => a.minimumTeam)), roles };
    const result = services.calculator.calculate(data);
    expect(errorsOf(result)).toEqual([]);
    expect(result.summary.monthlyUncoveredMinutes).toBe(0);
  });

  it('a quiet night band lowers the 12x36 team', () => {
    const services = servicesOn();
    const base = formFor(services, 'seguranca', 'portaria', [], { regime: '12x36' });
    const roles = base.roles.map((r) => ({ ...r, minStaff: 2, bands: [{ id: 'n', from: '19:00', to: '07:00', staff: 1 }] }));
    const [advice] = services.calculator.calculate({ ...base, roles }).staffing;
    // Two on the day shift and one on the night shift, each alternating days.
    expect(advice.minimumTeam).toBe(6);
  });
});

describe('doormen on a 24-hour post', () => {
  it('12x36 with 4 people: day, night, day, night, alternating', () => {
    const services = servicesOn();
    const result = services.calculator.calculate(formFor(services, 'seguranca', 'portaria', [4], { regime: '12x36' }));
    expect(result.summary.coverage).toBe(1);
    const firstTwoDays = result.schedule.employees.map((e) => e.weeks[0].slice(0, 2).map((c) => (c.type === 'work' ? c.start / 60 : null)));
    expect(firstTwoDays).toEqual([[7, null], [19, null], [null, 7], [null, 19]]);
  });

  it('12x36 with 3 people covers the most it can: 3 of the 4 posts', () => {
    const services = servicesOn();
    const result = services.calculator.calculate(formFor(services, 'seguranca', 'portaria', [3], { regime: '12x36' }));
    expect(result.summary.coverage).toBeCloseTo(0.75, 5);
    expect(result.staffing[0]).toMatchObject({ requiredHires: 1, minimumTeam: 4 });
  });

  it('5x2 covers the post with 6 people; with 5 the weekly rest of 35 h leaves a little uncovered', () => {
    // The night turn ends at 07:00: after a rest day the next shift may start only 35 h later,
    // so the night worker cannot go back to the morning turn, and 5 people are not enough.
    const services = servicesOn();
    const six = services.calculator.calculate(formFor(services, 'seguranca', 'portaria', [6], { regime: '5x2' }));
    expect(errorsOf(six)).toEqual([]);
    expect(six.summary.coverage).toBe(1);
    expect(six.staffing[0].minimumTeam).toBe(6);
    const five = services.calculator.calculate(formFor(services, 'seguranca', 'portaria', [5], { regime: '5x2' }));
    expect(errorsOf(five)).toEqual([]);
    expect(five.summary.coverage).toBeGreaterThan(0.97);
  });
});
