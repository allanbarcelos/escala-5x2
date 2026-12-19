import { demandMinutes, demandOf, peakOf, shortfallMinutes } from '../lib/demand.js';
import { nightMinutes, windowOf } from '../lib/time.js';

const MINUTES_PER_DAY = 1440;
const PREFERENCE_TEAM = { early: 'first', late: 'last' };

// Builds the schedule of a whole cycle (the weeks after which it repeats): which days each
// person works, at what time, with how much overtime, and how well each day is covered.
// Each role is planned on its own, so the advisor can rebuild one role with extra people.
//
// In 5x2 and revezamento each person has a home turn (team): the opening, a middle or the
// closing turn. Home turns keep the 11 hours between shifts and make the schedule easy to
// follow. Rest days are planned for the whole role; on a day when another turn is short and
// theirs is not, someone may work that other turn if it keeps the 11 hours (RestDayPlanner
// plans it ahead, ShiftPlacementService lends people on the day).
//
// How many people each turn needs comes from the role's demand: its minimum all day, or the
// count of a time band (see lib/demand.js).
export class ScheduleBuilder {
  constructor({ limitsService, placement, restDayPlanner, alternatingPlanner, laborRulesRepository }) {
    this.limitsService = limitsService;
    this.placement = placement;
    this.restDayPlanner = restDayPlanner;
    this.alternatingPlanner = alternatingPlanner;
    this.laborRulesRepository = laborRulesRepository;
  }

  windows(days) {
    return days.map((d) => (d.open ? windowOf({ open: d.from, close: d.to }) : null));
  }

  cycleWeeks(limits, days, sundayWeeks) {
    if (limits.regime.kind === 'alternating') return 2;
    return days[6]?.open ? Math.max(1, sundayWeeks) : 1;
  }

  build({ days, roles, employees, limits, sundayWeeks }) {
    const weeks = this.cycleWeeks(limits, days, sundayWeeks);
    const roleResults = roles.map((role) => this.buildRole({
      days,
      role,
      employees: employees.filter((e) => e.roleId === role.id),
      limits,
      sundayWeeks,
      weeks,
    }));
    return {
      weeks,
      roles: roleResults.map(({ role, coverage }) => ({ role, coverage })),
      employees: roleResults.flatMap((r) => r.employees),
    };
  }

  buildRole({ days, role, employees, limits, sundayWeeks, weeks }) {
    const windows = this.windows(days);
    const people = employees.map((e, rank) => ({
      ...e,
      rank,
      preference: e.shiftPreference ?? 'any',
      work: this.limitsService.employeeDailyMinutes(limits, e.weeklyHours),
    }));
    return limits.regime.kind === 'alternating'
      ? this.buildAlternating({ windows, role, people, limits, weeks })
      : this.buildRestDays({ windows, days, role, people, limits, sundayWeeks, weeks });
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

  // Splits people into teams in proportion to each team's weekly need. People who prefer the
  // opening or closing turn go there first; the others fill the remaining places in order.
  assignTeams(people, teamNeed) {
    const teams = teamNeed.length;
    const weekly = teamNeed.map((need) => need.reduce((s, n) => s + n, 0));
    const total = weekly.reduce((s, n) => s + n, 0) || 1;
    const exact = weekly.map((w) => (people.length * w) / total);
    const sizes = exact.map(Math.floor);
    const byRemainder = exact.map((x, i) => ({ i, r: x - Math.floor(x) })).sort((a, b) => b.r - a.r || a.i - b.i);
    for (let k = 0; sizes.reduce((s, n) => s + n, 0) < people.length; k += 1) sizes[byRemainder[k % teams].i] += 1;

    const team = new Map();
    const free = [...sizes];
    const place = (p, preferred) => {
      const order = [...Array(teams).keys()].sort((a, b) => Math.abs(a - preferred) - Math.abs(b - preferred) || a - b);
      const t = order.find((i) => free[i] > 0) ?? preferred;
      free[t] -= 1;
      team.set(p.id, t);
    };
    const byRank = [...people].sort((a, b) => a.rank - b.rank);
    for (const p of byRank) if (PREFERENCE_TEAM[p.preference] === 'first') place(p, 0);
    for (const p of byRank) if (PREFERENCE_TEAM[p.preference] === 'last') place(p, teams - 1);
    for (const p of byRank) if (!team.has(p.id)) place(p, [...Array(teams).keys()].find((i) => free[i] > 0) ?? 0);
    return team;
  }

  buildRestDays({ windows, days, role, people, limits, sundayWeeks, weeks }) {
    const open = days.map((d) => Boolean(d.open));
    const { spans, slots, teams, slotOf, teamNeed, demand } = this.layout({ windows, role, limits });
    const teamOf = this.assignTeams(people, teamNeed);

    // Rest days and turns for the whole role at once: which turns may follow each other on
    // consecutive days, so nobody gets less than 11 hours between shifts.
    const forbidden = this.forbiddenTurns({ windows, spans, slots, teams, slotOf, limits });
    const plan = this.restDayPlanner.planTurns({
      people: people.map((p) => ({ ...p, team: teamOf.get(p.id) })),
      teamNeed,
      open,
      workDays: limits.workDays,
      weeks,
      sundayWeeks,
      forbidden,
    });

    const cells = new Map(people.map((p) => [p.id, Array.from({ length: weeks }, () => Array(7).fill(null))]));
    const coverage = Array.from({ length: weeks }, () => Array(7).fill(null));
    const context = { windows, spans, slots, role, people, limits, weeks, plan, slotOf, demand };
    // The cycle repeats, so the first day follows the last one: a first pass finds how the
    // cycle ends, and the second pass starts from there.
    const warmUp = this.placeCycle({ ...context, last: new Map() });
    const cycleMinutes = weeks * 7 * MINUTES_PER_DAY;
    const seeded = new Map([...warmUp].map(([id, end]) => [id, end - cycleMinutes]));
    this.placeCycle({ ...context, last: seeded, cells, coverage });
    return {
      role,
      coverage,
      employees: people.map((p) => ({ employee: p, team: teamOf.get(p.id), teams, weeks: cells.get(p.id) })),
    };
  }

  // forbidden[d][a][b]: whether turn a on day d followed by turn b on the next day leaves less
  // than 11 hours between the shifts (e.g. closing at 22:00, opening at 08:00).
  forbiddenTurns({ windows, spans, slots, teams, slotOf, limits }) {
    const turns = [...Array(teams).keys()];
    return windows.map((today, d) => {
      const n = (d + 1) % 7;
      const tomorrow = windows[n];
      return turns.map((a) => turns.map((b) => {
        if (!today || !tomorrow) return false;
        const end = this.placement.slotStart(today, slots[d], slotOf(a, d), spans[d]) + spans[d];
        const start = MINUTES_PER_DAY + this.placement.slotStart(tomorrow, slots[n], slotOf(b, n), spans[n]);
        return start - end < limits.interShiftMinutes;
      }));
    });
  }

  // Places every day of the cycle in order. `last` maps person → end of their latest shift
  // (absolute minutes from the cycle start); it is updated and returned.
  placeCycle({ windows, spans, slots, people, limits, weeks, plan, slotOf, demand, last, cells = null, coverage = null }) {
    for (let week = 0; week < weeks; week += 1) {
      for (let day = 0; day < 7; day += 1) {
        const absoluteDay = week * 7 + day;
        const window = windows[day];
        const present = people.filter((p) => plan[week][p.id]?.[day] >= 0);
        const placed = this.placement.placeDay({
          window,
          span: spans[day],
          demand: demand[day],
          limits,
          workers: present.map((p) => ({
            id: p.id,
            rank: p.rank,
            work: p.work,
            slot: window ? slotOf(plan[week][p.id][day], day) : 0,
            previousEnd: last.has(p.id) ? last.get(p.id) - absoluteDay * MINUTES_PER_DAY : null,
            nextStart: this.nextStart({ plan, windows, spans, slots, id: p.id, week, day, weeks, slotOf }),
          })),
        });
        if (coverage) coverage[week][day] = this.coverageCell(demand[day], placed);
        const byPerson = new Map(placed.shifts.map((s) => [s.employeeId, s]));
        for (const p of people) {
          const shift = byPerson.get(p.id);
          if (shift) {
            if (cells) cells.get(p.id)[week][day] = this.workCell(shift);
            last.set(p.id, absoluteDay * MINUTES_PER_DAY + shift.end);
          } else if (cells) {
            cells.get(p.id)[week][day] = { type: window ? 'rest' : 'closed' };
          }
        }
      }
    }
    return last;
  }

  // Start of this person's planned turn on the next day, if they work it, relative to this
  // day's midnight (the cycle wraps around). Only the very next day matters for the 11 hours.
  nextStart({ plan, windows, spans, slots, id, week, day, weeks, slotOf }) {
    const nextDay = (day + 1) % 7;
    const nextWeek = day === 6 ? (week + 1) % weeks : week;
    const window = windows[nextDay];
    const team = plan[nextWeek][id]?.[nextDay] ?? -1;
    if (!window || team < 0) return null;
    return MINUTES_PER_DAY + this.placement.slotStart(window, slots[nextDay], slotOf(team, nextDay), spans[nextDay]);
  }

  buildAlternating({ windows, role, people, limits, weeks }) {
    const longest = windows.filter(Boolean).sort((a, b) => b.length - a.length)[0] ?? null;
    const shiftNeed = this.alternatingShiftNeed(longest, role, limits);
    const { posts, assignments } = this.alternatingPlanner.plan({ people, shiftNeed, window: longest, shiftMinutes: limits.shiftMinutes });
    const demand = windows.map((w) => demandOf(w, role));
    const cells = new Map(people.map((p) => [p.id, Array.from({ length: weeks }, () => Array(7).fill(null))]));
    const coverage = Array.from({ length: weeks }, () => Array(7).fill(null));

    for (let week = 0; week < weeks; week += 1) {
      for (let day = 0; day < 7; day += 1) {
        const window = windows[day];
        const parity = (week * 7 + day) % 2;
        const shifts = [];
        for (const p of people) {
          const a = assignments.get(p.id);
          // An unavailable day in 12x36 is an absence: the post is left uncovered that day.
          if (!window || a.parity !== parity || p.unavailableDays?.[day]) {
            cells.get(p.id)[week][day] = { type: window ? 'rest' : 'closed' };
            continue;
          }
          const { start, end } = this.alternatingPlanner.shiftTimes(window, a.shift, limits.shiftMinutes);
          if (end <= start) {
            cells.get(p.id)[week][day] = { type: 'rest' };
            continue;
          }
          const shift = { employeeId: p.id, start, end, work: end - start, breakMinutes: 0, overtime: 0, layer: a.layer, slot: a.shift, extra: a.extra };
          shifts.push(shift);
          cells.get(p.id)[week][day] = this.workCell(shift);
        }
        // Hours when fewer people are on duty than the demand asks for stay uncovered.
        let required = 0;
        for (const post of window ? posts : []) {
          const { start, end } = this.alternatingPlanner.shiftTimes(window, post.shift, limits.shiftMinutes);
          if (end > start) required += 1;
        }
        const uncovered = shortfallMinutes(demand[day], shifts);
        coverage[week][day] = this.coverageCell(demand[day], {
          shifts,
          required,
          present: shifts.length,
          gapMinutes: uncovered,
          overtimeMinutes: 0,
          uncoveredMinutes: uncovered,
        });
      }
    }
    return {
      role,
      coverage,
      employees: people.map((p) => ({ employee: p, team: assignments.get(p.id).shift, teams: 0, weeks: cells.get(p.id) })),
    };
  }

  workCell(shift) {
    const night = this.laborRulesRepository.nightWork();
    return {
      type: 'work',
      start: shift.start,
      end: shift.end,
      work: shift.work + shift.overtime,
      breakMinutes: shift.breakMinutes,
      overtime: shift.overtime,
      night: nightMinutes(shift.start, shift.end, night.startMinute, night.endMinute),
      extra: shift.extra,
      slot: shift.slot,
    };
  }

  // People each 12-hour shift of the day needs: the most the demand asks for during it.
  alternatingShiftNeed(window, role, limits) {
    if (!window) return [];
    const demand = demandOf(window, role);
    const shifts = Math.ceil(window.length / limits.shiftMinutes);
    return Array.from({ length: shifts }, (_, shift) => {
      const { start, end } = this.alternatingPlanner.shiftTimes(window, shift, limits.shiftMinutes);
      return peakOf(demand, start, end);
    });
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
    };
  }
}
