import { describe, expect, it } from 'vitest';
import { RestDayPlanner } from '../RestDayPlanner.js';

const planner = new RestDayPlanner();
const person = (i, extra = {}) => ({ id: `p${i}`, rank: i, unavailableDays: Array(7).fill(false), fixedRestDay: -1, ...extra });
const ALL_OPEN = Array(7).fill(true);

describe('rest days', () => {
  it('gives everyone 2 rest days and covers 7 days with 7 people for 5 a day', () => {
    const people = Array.from({ length: 7 }, (_, i) => person(i));
    const [week] = planner.plan({ people, need: Array(7).fill(5), open: ALL_OPEN, workDays: 5, weeks: 1, sundayWeeks: 0 });
    for (const p of people) expect(week[p.id].filter(Boolean)).toHaveLength(5);
    for (let d = 0; d < 7; d += 1) expect(people.filter((p) => week[p.id][d]).length).toBe(5);
  });

  it('respects unavailable days and the fixed rest day', () => {
    const people = [person(0, { unavailableDays: [false, false, true, false, false, false, false], fixedRestDay: 6 })];
    const [week] = planner.plan({ people, need: Array(7).fill(1), open: ALL_OPEN, workDays: 5, weeks: 1, sundayWeeks: 0 });
    expect(week.p0[2]).toBe(false);
    expect(week.p0[6]).toBe(false);
  });

  it('rotates Sundays off: everyone rests on Sunday within the cycle', () => {
    const people = Array.from({ length: 6 }, (_, i) => person(i));
    const plan = planner.plan({ people, need: Array(7).fill(4), open: ALL_OPEN, workDays: 5, weeks: 3, sundayWeeks: 3 });
    for (const p of people) expect(plan.some((week) => !week[p.id][6])).toBe(true);
  });

  it('never works both days of a forbidden pair', () => {
    const forbidBoth = [false, false, false, false, false, true, false]; // Saturday → Sunday
    const people = Array.from({ length: 3 }, (_, i) => person(i, { forbidBoth }));
    const plan = planner.plan({ people, need: Array(7).fill(2), open: ALL_OPEN, workDays: 5, weeks: 3, sundayWeeks: 3 });
    for (const week of plan) for (const p of people) expect(week[p.id][5] && week[p.id][6]).toBe(false);
  });

  it('closed days are always rest days', () => {
    const open = [true, true, true, true, true, false, false];
    const [week] = planner.plan({ people: [person(0)], need: [1, 1, 1, 1, 1, 0, 0], open, workDays: 5, weeks: 1, sundayWeeks: 4 });
    expect(week.p0).toEqual([true, true, true, true, true, false, false]);
  });
});
