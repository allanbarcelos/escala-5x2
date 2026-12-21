import { demandMinutes, demandOf, peakOf, shortfallMinutes } from '../lib/demand.js';
import { nightOf, windowOf } from '../lib/time.js';
import { requiredRest } from './RestDayPlanner.js';

const MINUTES_PER_DAY = 1440;
const PREFERENCE_TEAM = { early: 'first', late: 'last' };
const OVERRIDE_KEY = /^(\d{1,2})-([0-6])$/;

// Builds the schedule of a whole cycle (the weeks after which it repeats): which days each
// person works, at what time, with how much overtime, and how well each day is covered.
// Each role is planned on its own, so the advisor can rebuild one role with extra people.
//
// In 5x2 and revezamento each person has a home turn (team): the opening, a middle or the
// closing turn. Home turns keep the rest between shifts and make the schedule easy to follow.
// Rest days are planned for the whole role; on a day when another turn is short and theirs is
// not, someone may work that other turn if it keeps the rest (RestDayPlanner plans it ahead,
// ShiftPlacementService lends people on the day). 12x36 rotates people over fixed shifts
// (AlternatingPlanner).
//
// How many people each turn needs comes from the role's demand: its minimum all day, or the
// count of a time band (see lib/demand.js). People marked absent (vacation, leave) are left out
// and shown as absent. Manual edits (overrides) are applied last; the legal check then judges
// the edited schedule like any other.
export class ScheduleBuilder {
  constructor({ limitsService, placement, restDayPlanner, alternatingPlanner }) {
    this.limitsService = limitsService;
    this.placement = placement;
    this.restDayPlanner = restDayPlanner;
    this.alternatingPlanner = alternatingPlanner;
  }

  windows(days) {
    return days.map((d) => (d.open ? windowOf({ open: d.from, close: d.to }) : null));
  }

  // Weeks of a 5x2 or revezamento cycle: the Sunday rotation; doubled when it is odd and a
  // woman needs a Sunday off every other week.
  cycleWeeks(limits, days, sundayWeeks, employees = []) {
    if (!days[6]?.open) return 1;
    const weeks = Math.max(1, sundayWeeks);
    const women = limits.womenSundayWeeks && employees.some((e) => e.sex === 'F' && !e.absent);
    if (women && weeks > limits.womenSundayWeeks && weeks % limits.womenSundayWeeks) return weeks * limits.womenSundayWeeks;
    return weeks;
  }

  build({ days, roles, employees, limits, sundayWeeks, overrides = {} }) {
    const present = employees.filter((e) => !e.absent);
    const absent = employees.filter((e) => e.absent);
    let weeks;
    if (limits.regime.kind === 'alternating') {
      weeks = roles.reduce((w, role) => lcm(w, this.alternatingPlan({ days, role, people: this.people(present.filter((e) => e.roleId === role.id), limits), limits }).weeks), 2);
    } else {
      weeks = this.cycleWeeks(limits, days, sundayWeeks, present);
    }
    const roleResults = roles.map((role) => this.buildRole({
      days,
      role,
      employees: present.filter((e) => e.roleId === role.id),
      limits,
      sundayWeeks,
      weeks,
      overrides,
    }));
    const windows = this.windows(days);
    const away = absent.map((e) => ({
      employee: { ...e, rank: 0 },
      team: 0,
      teams: 0,
      absent: true,
      weeks: Array.from({ length: weeks }, () => windows.map((w) => ({ type: w ? 'absent' : 'closed' }))),
    }));
    return {
      weeks,
      roles: roleResults.map(({ role, coverage, overlapping }) => ({ role, coverage, overlapping: Boolean(overlapping) })),
      employees: [...roleResults.flatMap((r) => r.employees), ...away],
    };
  }

  // People of a role with what the planners need: daily work, preference, the rules for
  // minors (no night work) and women (Sunday off every other week).
  people(employees, limits) {
    return employees.map((e, rank) => ({
      ...e,
      rank,
      preference: e.shiftPreference ?? 'any',
      work: this.limitsService.employeeDailyMinutes(limits, e.weeklyHours),
      // Minors may not work at night; nor may people who cannot do overtime, since the reduced
      // night hour would put them above their contract.
      noNight: (Boolean(e.minor) && limits.minors.noNightWork) || this.limitsService.weeklyOvertimeBudget(limits, e) === 0,
      sundayWeeks: e.sex === 'F' ? limits.womenSundayWeeks : null,
      overtimeBudget: this.limitsService.weeklyOvertimeBudget(limits, e),
    }));
  }

  buildRole({ days, role, employees, limits, sundayWeeks, weeks, overrides = {} }) {
    const windows = this.windows(days);
    const people = this.people(employees, limits);
    const built = limits.regime.kind === 'alternating'
      ? this.buildAlternating({ days, windows, role, people, limits, weeks })
      : this.buildRestDays({ windows, days, role, people, limits, sundayWeeks, weeks: weeks ?? this.cycleWeeks(limits, days, sundayWeeks, employees) });
    return this.applyOverrides({ built, overrides, windows, limits });
  }

  // Full shift (work + break) of the role on a window, never longer than the window.
  spanOf(limits, window) {
    const work = this.limitsService.workThatFits(limits, limits.dailyMinutes, window.length);
    return Math.min(window.length, this.limitsService.spanFor(limits, work));
  }

  // Slots of each day and the team layout: how many teams (the most slots in a day), which
  // slot each team works on each day, and what each team needs per day.
  layout({ windows, role, limits }) {
    const spans = windows.map((w) => (w ? this.spanOf(limits, w) : 0));
    const demand = windows.map((w) => demandOf(w, role));
    const needs = windows.map((w, d) => (w ? this.placement.dayNeed(w, spans[d], demand[d]) : null));
    const slots = needs.map((n) => (n ? Math.max(1, n.slots) : 0));
    const teams = Math.max(1, ...slots);
    const slotOf = (team, d) => this.placement.mapSlot(team, teams, slots[d]);
    // A day with fewer slots than teams shares each slot's need among the teams mapped to it.
    const teamNeed = Array.from({ length: teams }, (_, team) => windows.map((w, d) => {
      if (!w || !needs[d]) return 0;
      const sharing = Array.from({ length: teams }, (_, t) => slotOf(t, d)).filter((s) => s === slotOf(team, d)).length;
      return needs[d].need[slotOf(team, d)] / sharing;
    }));
    return { spans, slots, teams, slotOf, teamNeed, demand };
  }

  // Start and end of each team's turn on each day (minutes from that day's midnight).
  turnTimes({ windows, spans, slots, teams, slotOf }) {
    return windows.map((w, d) => Array.from({ length: teams }, (_, team) => {
      if (!w) return null;
      const start = this.placement.slotStart(w, slots[d], slotOf(team, d), spans[d]);
      return { start, end: start + spans[d] };
    }));
  }

  // Splits people into teams in proportion to each team's weekly need. Minors go to the turns
  // with the least night work; people who prefer the opening or closing turn go there next;
  // the others fill the remaining places in order.
  assignTeams(people, teamNeed, teamNight = []) {
    const teams = teamNeed.length;
    const weekly = teamNeed.map((need) => need.reduce((s, n) => s + n, 0));
    const total = weekly.reduce((s, n) => s + n, 0) || 1;
    const exact = weekly.map((w) => (people.length * w) / total);
    const sizes = exact.map(Math.floor);
    const byRemainder = exact.map((x, i) => ({ i, r: x - Math.floor(x) })).sort((a, b) => b.r - a.r || a.i - b.i);
    for (let k = 0; sizes.reduce((s, n) => s + n, 0) < people.length; k += 1) sizes[byRemainder[k % teams].i] += 1;

    const team = new Map();
    const free = [...sizes];
    const place = (p, order) => {
      const t = order.find((i) => free[i] > 0) ?? order[0];
      free[t] -= 1;
      team.set(p.id, t);
    };
    const near = (preferred) => [...Array(teams).keys()].sort((a, b) => Math.abs(a - preferred) - Math.abs(b - preferred) || a - b);
    const byRank = [...people].sort((a, b) => a.rank - b.rank);
    const daytime = [...Array(teams).keys()].sort((a, b) => (teamNight[a] ?? 0) - (teamNight[b] ?? 0) || a - b);
    for (const p of byRank) if (p.noNight) place(p, daytime);
    for (const p of byRank) if (!team.has(p.id) && PREFERENCE_TEAM[p.preference] === 'first') place(p, near(0));
    for (const p of byRank) if (!team.has(p.id) && PREFERENCE_TEAM[p.preference] === 'last') place(p, near(teams - 1));
    for (const p of byRank) if (!team.has(p.id)) place(p, near([...Array(teams).keys()].find((i) => free[i] > 0) ?? 0));
    return team;
  }

  buildRestDays({ windows, days, role, people, limits, sundayWeeks, weeks }) {
    const open = days.map((d) => Boolean(d.open));
    const { spans, slots, teams, slotOf, teamNeed, demand } = this.layout({ windows, role, limits });
    const times = this.turnTimes({ windows, spans, slots, teams, slotOf });
    const nightTurns = times.map((row) => row.map((t) => (t ? nightOf(t.start, t.end, limits.night).clock > 0 : false)));
    const teamNight = Array.from({ length: teams }, (_, t) => nightTurns.filter((row) => row[t]).length);
    const teamOf = this.assignTeams(people, teamNeed, teamNight);

    // Rest days and turns for the whole role at once, keeping the rest between shifts (with
    // the weekly rest) and at most six days in a row.
    const plan = this.restDayPlanner.planTurns({
      people: people.map((p) => ({ ...p, team: teamOf.get(p.id) })),
      teamNeed,
      open,
      workDays: limits.workDays,
      weeks,
      sundayWeeks,
      times,
      interShiftMinutes: limits.interShiftMinutes,
      maxConsecutive: limits.maxConsecutiveDays,
      restDays: limits.restDays,
      nightTurns,
    });

    const cells = new Map(people.map((p) => [p.id, Array.from({ length: weeks }, () => Array(7).fill(null))]));
    const coverage = Array.from({ length: weeks }, () => Array(7).fill(null));
    const context = { windows, spans, slots, role, people, limits, weeks, plan, slotOf, demand };
    // The cycle repeats, so the first day follows the last one: a first pass finds how the
    // cycle ends, and the second pass starts from there.
    const warmUp = this.placeCycle({ ...context, last: new Map() });
    const cycleDays = weeks * 7;
    const seeded = new Map([...warmUp].map(([id, end]) => [id, { end: end.end - cycleDays * MINUTES_PER_DAY, day: end.day - cycleDays }]));
    this.placeCycle({ ...context, last: seeded, cells, coverage });
    return {
      role,
      coverage,
      demand,
      times: { kind: 'rest-days', spans, slots, slotOf, teamOf },
      people,
      employees: people.map((p) => ({ employee: p, team: teamOf.get(p.id), teams, weeks: cells.get(p.id) })),
    };
  }

  // Places every day of the cycle in order. `last` maps person → { end, day } of their latest
  // shift (absolute minutes and day from the cycle start); it is updated and returned.
  placeCycle({ windows, spans, slots, people, limits, weeks, plan, slotOf, demand, last, cells = null, coverage = null }) {
    const budget = new Map();
    for (let week = 0; week < weeks; week += 1) {
      for (const p of people) budget.set(p.id, p.overtimeBudget);
      for (let day = 0; day < 7; day += 1) {
        const absoluteDay = week * 7 + day;
        const window = windows[day];
        const present = people.filter((p) => plan[week][p.id]?.[day] >= 0);
        const placed = this.placement.placeDay({
          window,
          span: spans[day],
          demand: demand[day],
          limits,
          workers: present.map((p) => {
            const previous = last.get(p.id);
            const next = this.nextShift({ plan, windows, spans, slots, id: p.id, week, day, weeks, slotOf });
            return {
              id: p.id,
              rank: p.rank,
              work: p.work,
              noNight: p.noNight,
              overtimeBudget: budget.get(p.id),
              slot: window ? slotOf(plan[week][p.id][day], day) : 0,
              previousEnd: previous ? previous.end - absoluteDay * MINUTES_PER_DAY : null,
              // 11 hours, plus 24 hours for each rest day in between.
              previousRequired: previous ? requiredRest(absoluteDay - previous.day, limits.interShiftMinutes, limits.restDays) : null,
              nextStart: next?.start ?? null,
              nextRequired: next ? requiredRest(next.gap, limits.interShiftMinutes, limits.restDays) : null,
            };
          }),
        });
        if (coverage) coverage[week][day] = this.coverageCell(demand[day], placed);
        const byPerson = new Map(placed.shifts.map((s) => [s.employeeId, s]));
        for (const p of people) {
          const shift = byPerson.get(p.id);
          if (shift) {
            if (cells) cells.get(p.id)[week][day] = this.workCell(shift, limits);
            budget.set(p.id, budget.get(p.id) - shift.overtime);
            last.set(p.id, { end: absoluteDay * MINUTES_PER_DAY + shift.end, day: absoluteDay });
          } else if (cells) {
            cells.get(p.id)[week][day] = { type: window ? 'rest' : 'closed' };
          }
        }
      }
    }
    return last;
  }

  // Start of this person's next planned shift after this day (the cycle wraps around),
  // relative to this day's midnight, and how many days ahead it is: { start, gap } or null.
  nextShift({ plan, windows, spans, slots, id, week, day, weeks, slotOf }) {
    for (let gap = 1; gap <= 7; gap += 1) {
      const absolute = week * 7 + day + gap;
      const nextWeek = Math.floor(absolute / 7) % weeks;
      const nextDay = absolute % 7;
      const window = windows[nextDay];
      const team = plan[nextWeek][id]?.[nextDay] ?? -1;
      if (!window || team < 0) continue;
      return { start: gap * MINUTES_PER_DAY + this.placement.slotStart(window, slots[nextDay], slotOf(team, nextDay), spans[nextDay]), gap };
    }
    return null;
  }

  // The 12x36 rotation of a role: fixed shifts from the longest window, and how many people
  // each needs (the most any day's demand asks for during it).
  alternatingPlan({ days, role, people, limits }) {
    const windows = this.windows(days);
    const longest = windows.filter(Boolean).sort((a, b) => b.length - a.length)[0] ?? null;
    const shifts = this.alternatingPlanner.shiftsOf(longest, limits.shiftMinutes);
    const shiftNeed = this.alternatingShiftNeed(windows, role, shifts);
    return { ...this.alternatingPlanner.plan({ people, shiftNeed, shifts }), shiftNeed };
  }

  alternatingShiftNeed(windows, role, shifts) {
    return shifts.map((shift) => Math.max(0, ...windows.map((w) => {
      const part = this.alternatingPlanner.clip(shift, w);
      return part ? peakOf(demandOf(w, role), part.start, part.end) : 0;
    })));
  }

  buildAlternating({ days, windows, role, people, limits, weeks }) {
    const rotation = this.alternatingPlan({ days, role, people, limits });
    const cycle = weeks ?? rotation.weeks;
    const demand = windows.map((w) => demandOf(w, role));
    const cells = new Map(people.map((p) => [p.id, Array.from({ length: cycle }, () => Array(7).fill(null))]));
    const coverage = Array.from({ length: cycle }, () => Array(7).fill(null));

    for (let week = 0; week < cycle; week += 1) {
      for (let day = 0; day < 7; day += 1) {
        const window = windows[day];
        const absoluteDay = week * 7 + day;
        const shifts = [];
        let required = 0;
        rotation.shifts.forEach((fixed, s) => {
          const part = this.alternatingPlanner.clip(fixed, window);
          if (!part) return;
          for (const { person } of this.alternatingPlanner.owners(rotation, absoluteDay, s)) {
            required += 1;
            // An unavailable day in 12x36 is an absence: the post is left uncovered that day.
            if (!person || person.unavailableDays?.[day]) continue;
            const shift = { employeeId: person.id, start: part.start, end: part.end, work: part.end - part.start, breakMinutes: 0, overtime: 0, layer: 0, slot: s, extra: false };
            shifts.push(shift);
            cells.get(person.id)[week][day] = this.workCell(shift, limits);
          }
        });
        for (const p of people) if (!cells.get(p.id)[week][day]) cells.get(p.id)[week][day] = { type: window ? 'rest' : 'closed' };
        const uncovered = shortfallMinutes(demand[day], shifts);
        coverage[week][day] = this.coverageCell(demand[day], {
          shifts,
          required,
          present: shifts.length,
          gapMinutes: uncovered,
          overtimeMinutes: 0,
          uncoveredMinutes: uncovered,
          breakGapMinutes: 0,
        });
      }
    }
    const positionOf = new Map();
    rotation.lines.forEach((line) => line.positions.forEach((p, i) => { if (p) positionOf.set(p.id, { line, i }); }));
    return {
      role,
      coverage,
      demand,
      times: { kind: 'alternating', rotation },
      people,
      // Two overlapping shifts: the window is between 12 and 24 hours.
      overlapping: rotation.shifts.length === 2 && rotation.shifts[1].start < rotation.shifts[0].end,
      employees: people.map((p) => {
        const at = positionOf.get(p.id);
        const shift = at ? at.line.shifts[at.i % at.line.shifts.length] : 0;
        return { employee: p, team: shift, teams: 0, weeks: cells.get(p.id) };
      }),
    };
  }

  // Manual edits: { [employeeId]: { 'week-day': 'rest' | 'work' } }. A rest day turned into work
  // gets the person's usual turn; coverage of the edited days is measured again.
  applyOverrides({ built, overrides, windows, limits }) {
    const edited = new Set();
    for (const row of built.employees) {
      const edits = overrides?.[row.employee.id];
      if (!edits || typeof edits !== 'object') continue;
      for (const [key, value] of Object.entries(edits)) {
        const match = OVERRIDE_KEY.exec(key);
        if (!match) continue;
        const [week, day] = [Number(match[1]), Number(match[2])];
        const cell = row.weeks[week]?.[day];
        if (!cell || !windows[day]) continue;
        if (value === 'rest' && cell.type === 'work') {
          row.weeks[week][day] = { type: 'rest', manual: true };
          edited.add(`${week}-${day}`);
        } else if (value === 'work' && cell.type === 'rest') {
          const shift = this.usualShift({ built, person: built.people.find((p) => p.id === row.employee.id), team: row.team, day, window: windows[day], limits });
          if (!shift) continue;
          row.weeks[week][day] = { ...this.workCell({ employeeId: row.employee.id, ...shift, overtime: 0, layer: -1, extra: false }, limits), manual: true };
          edited.add(`${week}-${day}`);
        }
      }
    }
    for (const key of edited) {
      const [week, day] = key.split('-').map(Number);
      const shifts = built.employees.map((r) => r.weeks[week][day]).filter((c) => c?.type === 'work');
      const uncovered = shortfallMinutes(built.demand[day], shifts);
      const old = built.coverage[week][day];
      built.coverage[week][day] = {
        ...old,
        present: shifts.length,
        gapMinutes: uncovered + shifts.reduce((s, c) => s + c.overtime, 0),
        uncoveredMinutes: uncovered,
        manual: true,
      };
    }
    return built;
  }

  // The turn a person usually works on a day: their home turn (5x2, revezamento) or their
  // fixed shift (12x36).
  usualShift({ built, person, team, day, window, limits }) {
    if (!person) return null;
    if (built.times.kind === 'alternating') {
      const fixed = built.times.rotation.shifts[team] ?? built.times.rotation.shifts[0];
      const part = fixed && this.alternatingPlanner.clip(fixed, window);
      return part ? { start: part.start, end: part.end, work: part.end - part.start, breakMinutes: 0, slot: team } : null;
    }
    const { spans, slots, slotOf } = built.times;
    const work = this.limitsService.workThatFits(limits, person.work, window.length);
    const span = this.limitsService.spanFor(limits, work);
    const slot = slotOf(team, day);
    const start = this.placement.slotStart(window, slots[day], slot, spans[day], span);
    return { start, end: start + span, work, breakMinutes: this.limitsService.breakFor(limits, work), slot };
  }

  // A worked day: clock times, work (regular + overtime), break, and the night work with the
  // minutes the reduced night hour adds (paid as overtime: they go beyond the contracted day).
  workCell(shift, limits) {
    // In 12x36 the pay already covers the night work carried past 5 a.m. (CLT, art. 59-A,
    // sole paragraph), and the reduced hour is paid through the night premium, not as overtime.
    const alternating = limits.regime.kind === 'alternating';
    const rules = alternating ? { ...limits.night, extendAfterNight: false } : limits.night;
    const night = nightOf(shift.start, shift.end, rules);
    return {
      type: 'work',
      start: shift.start,
      end: shift.end,
      work: shift.work + shift.overtime,
      breakMinutes: shift.breakMinutes,
      breakStart: shift.breakStart ?? null,
      overtime: shift.overtime,
      night: night.clock,
      nightLegal: night.legal,
      nightBonus: alternating ? 0 : night.bonus,
      extra: shift.extra,
      slot: shift.slot,
    };
  }

  coverageCell(demand, placed) {
    return {
      open: demand.length > 0,
      required: placed.required,
      present: placed.present,
      requiredMinutes: demandMinutes(demand),
      gapMinutes: placed.gapMinutes,
      overtimeMinutes: placed.overtimeMinutes,
      uncoveredMinutes: placed.uncoveredMinutes,
      breakGapMinutes: placed.breakGapMinutes ?? 0,
    };
  }
}

function gcd(a, b) {
  return b ? gcd(b, a % b) : a;
}

function lcm(a, b) {
  return (a * b) / gcd(a, b);
}
