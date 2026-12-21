import { describe, expect, it } from 'vitest';
import { servicesOn } from './helpers.js';

const services = servicesOn();
const limits = services.limits.resolve();
const { builder } = services;
const placement = builder.placement;
const worker = (id, slot, extra = {}) => ({ id, rank: Number(id.slice(1)), work: 504, slot, previousEnd: null, nextStart: null, ...extra });

describe('placing a day', () => {
  const window = { start: 7 * 60, end: 22 * 60, length: 15 * 60 };
  const span = 564;

  it('splits a 15-hour day in an opening and a closing turn', () => {
    expect(placement.slotsPerLayer(window.length, span)).toBe(2);
    const day = placement.placeDay({ window, minStaff: 1, span, limits, workers: [worker('p0', 0), worker('p1', 1)] });
    const [open, close] = [...day.shifts].sort((a, b) => a.start - b.start);
    expect(open.start).toBe(7 * 60);
    expect(close.end).toBe(22 * 60);
    expect(day.uncoveredMinutes).toBe(0);
    expect(day.overtimeMinutes).toBe(0);
  });

  it('covers a short gap with overtime, up to 2 hours', () => {
    // 10 hours open, one person: 8h24 + 1 h of break leaves 36 minutes.
    const ten = { start: 8 * 60, end: 18 * 60, length: 600 };
    const day = placement.placeDay({ window: ten, minStaff: 1, span: 564, limits, workers: [worker('p0', 0)] });
    expect(day.overtimeMinutes).toBe(36);
    expect(day.uncoveredMinutes).toBe(0);
    expect(day.shifts[0].end).toBe(18 * 60);
  });

  it('never extends a shift beyond 2 hours nor the day beyond 10 hours', () => {
    const day = placement.placeDay({ window, minStaff: 1, span, limits, workers: [worker('p0', 0)] });
    const overtime = Math.min(limits.overtimeCap, limits.dailyTotalCap - day.shifts[0].work);
    expect(day.shifts[0].overtime).toBe(overtime);
    expect(day.uncoveredMinutes).toBe(window.length - span - overtime);
  });

  it('does not lend someone to a turn that breaks the 11 hours', () => {
    // p1 closed at 22:00 yesterday: cannot open at 07:00 today.
    const day = placement.placeDay({
      window,
      minStaff: 1,
      span,
      limits,
      workers: [worker('p1', 1, { previousEnd: 22 * 60 - 1440 }), worker('p2', 1)],
    });
    const opener = day.shifts.find((s) => s.start === 7 * 60);
    expect(opener.employeeId).toBe('p2');
  });

  it('does not extend a shift into the 11 hours before tomorrow', () => {
    const ten = { start: 8 * 60, end: 18 * 60, length: 600 };
    // Starts again tomorrow at 04:30: leaving at 17:24 is fine, at 18:00 is not.
    const day = placement.placeDay({ window: ten, minStaff: 1, span: 564, limits, workers: [worker('p0', 0, { nextStart: 1440 + 270 })] });
    expect(day.shifts[0].end).toBeLessThanOrEqual(1440 + 270 - 660);
    expect(day.uncoveredMinutes).toBeGreaterThan(0);
  });
});
